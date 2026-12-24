// Smart summaries and tags: one Gemini call per bookmark turns a link or a
// YouTube video into a short summary and a few topical tags, stored on the
// bookmark row (`summary`, `tags`, `enrichStatus` in schema.server.ts).
//
// Server-only (`*.server.ts`): it reads GEMINI_API_KEY, fetches pages and
// imports drizzle/cheerio, so it must never reach the browser bundle. The
// server functions live in `enrich.ts`; the bulk backfill script
// (`scripts/enrich.ts`) calls `enrichBatch` directly. That batch is an operator
// tool for the owner's own backlog; everything a signed-in user can reach takes
// a `userId`.
import { and, asc, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks, user } from "#/db/schema.server";
import { type Folder, readSuggestions, stashPrompt } from "#/lib/stash";
import { dailyLimit, getAccess, takeAiCredit } from "./access.server";
import { UserError } from "./errors";
import { BROWSER_UA } from "./metadata.server";
import { loadPage } from "./page-parse.server";
import { readTextLimited, safeFetch } from "./ssrf.server";
import { xPostId } from "./x-post.server";

type Bookmark = typeof bookmarks.$inferSelect;

// One stateless request per bookmark on the Interactions API (the current
// Gemini API; `generateContent` is legacy). `gemini-3.5-flash-lite` is free of
// charge on the free tier for text and video input, so the feature costs
// nothing for a personal library.
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const GEMINI_ENDPOINT =
	"https://generativelanguage.googleapis.com/v1beta/interactions";
const GEMINI_MODELS = "https://generativelanguage.googleapis.com/v1beta/models";

// Roughly 1,500 words of page text: enough for a faithful summary of an article
// without letting one giant page eat the free tier's token budget.
const MAX_EXCERPT_CHARS = 6000;
const FETCH_TIMEOUT_MS = 8000;
const MAX_HTML_BYTES = 2 * 1024 * 1024;
// Video understanding can take a while; one bookmark must not hold a batch open
// forever if Google stalls.
const LLM_TIMEOUT_MS = 60_000;

// Prompt shared by the link and video branches: tells the model what JSON to
// produce and to ground itself in real content rather than invent a summary
// for a page we could not read.
const INSTRUCTIONS = [
	"You maintain a personal bookmark library. Read the item and reply with JSON only.",
	'- summary: 2-3 plain sentences saying what it is and what the reader or viewer gets from it. No hype, no "this article". Write in the same language as the content.',
	"- tags: 3-5 short lowercase topical tags (one or two words each, no '#').",
	"If the page text is missing, rely only on the title and description; do not invent details.",
].join("\n");

function isGeminiConfigured(): boolean {
	return Boolean(process.env.GEMINI_API_KEY?.trim());
}

const NOT_CONFIGURED =
	"Add GEMINI_API_KEY to the server's environment to turn on smart summaries";

// Counts for Settings. Selects only the status column, so the page loader
// never ships 4,000 bookmark rows just to show "N pending".
export async function enrichStats(userId: string) {
	const rows = await db
		.select({
			status: bookmarks.enrichStatus,
			count: sql<number>`count(*)::int`,
		})
		.from(bookmarks)
		.where(and(eq(bookmarks.userId, userId), isNull(bookmarks.archivedAt)))
		.groupBy(bookmarks.enrichStatus);

	const counts = { pending: 0, done: 0, failed: 0 };
	for (const row of rows) {
		if (row.status === "pending") counts.pending = row.count;
		else if (row.status === "done") counts.done = row.count;
		else if (row.status === "failed") counts.failed = row.count;
	}
	const access = await getAccess(userId);
	return {
		...counts,
		configured: isGeminiConfigured(),
		enabled: access?.aiEnabled ?? false,
		limit: access ? await dailyLimit(access) : 0,
	};
}

// For the admin page: whether Google accepts the key, not just whether one is
// set. Reading the model's description costs no quota.
export async function checkGeminiKey() {
	const key = process.env.GEMINI_API_KEY?.trim();
	if (!key) return "missing" as const;
	const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
	try {
		const response = await fetch(`${GEMINI_MODELS}/${model}`, {
			headers: { "x-goog-api-key": key },
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		});
		if (response.ok) return "ok" as const;
		return response.status < 500 && response.status !== 429
			? ("rejected" as const)
			: ("unreachable" as const);
	} catch {
		return "unreachable" as const;
	}
}

// One bookmark on request. Same Gemini work as a one-item batch, but scoped to
// the clicked id, so it can never pick up some other pending bookmark.
export async function enrichForUser(userId: string, id: number) {
	// Ownership first: someone else's id must look like a missing one, whether
	// or not the feature is configured.
	const own = and(eq(bookmarks.id, id), eq(bookmarks.userId, userId));
	const [bookmark] = await db.select().from(bookmarks).where(own).limit(1);
	if (!bookmark) throw new UserError("That bookmark no longer exists");
	const access = await getAccess(userId);
	if (!access?.aiEnabled) {
		throw new UserError("Smart summaries aren't switched on for your account");
	}
	if (!isGeminiConfigured()) throw new UserError(NOT_CONFIGURED);
	// Counted before the call, so a failed attempt uses one too.
	if (access.role !== "owner") {
		const limit = await dailyLimit(access);
		if (!(await takeAiCredit(userId, limit))) {
			throw new UserError(
				`You've used today's ${limit} summaries. Try again tomorrow.`,
			);
		}
	}

	const outcome = await enrichOne(bookmark);
	if (!outcome.ok) {
		if (outcome.reason === "missing_key") {
			throw new UserError(NOT_CONFIGURED);
		}
		if (outcome.reason === "rate_limit") {
			throw new UserError(
				"Gemini's free-tier limit was reached. Try again in a minute.",
			);
		}
		// Mark it failed like a batch does, so the CLI backfill can retry it
		// with `--retry-failed`; a rate limit above stays retryable instead.
		console.warn(`[enrich] bookmark ${bookmark.id} failed: ${outcome.message}`);
		await db.update(bookmarks).set({ enrichStatus: "failed" }).where(own);
		throw new UserError(
			"Could not summarize this bookmark. Check that the link is public and try again.",
		);
	}

	await db
		.update(bookmarks)
		.set({
			summary: outcome.summary,
			tags: outcome.tags,
			enrichStatus: "done",
			enrichedAt: new Date(),
		})
		.where(own);
	return { summary: outcome.summary, tags: outcome.tags };
}

export type EnrichOutcome =
	| { ok: true; summary: string; tags: string[] }
	| {
			ok: false;
			reason: "rate_limit" | "missing_key" | "failed";
			message: string;
	  };

export type EnrichBatchOptions = {
	// Small cap on purpose: the Settings button runs inside one HTTP request
	// (10 sequential video calls could hold it open for minutes).
	limit?: number;
	retryFailed?: boolean;
	// Pause between items so free-tier requests-per-minute limits are not hit
	// when the backfill script runs. The Settings button leaves this at 0.
	delayMs?: number;
};

export type EnrichBatchResult = {
	enriched: number;
	failed: number;
	rateLimited: boolean;
	missingKey: boolean;
};

// Works through up to `limit` bookmarks in id order. Pending first; failed ones
// are only retried when asked, so a dead URL cannot stall every batch.
export async function enrichBatch(
	options: EnrichBatchOptions = {},
): Promise<EnrichBatchResult> {
	const limit = Math.min(Math.max(options.limit ?? 5, 1), 20);
	const result: EnrichBatchResult = {
		enriched: 0,
		failed: 0,
		rateLimited: false,
		missingKey: false,
	};

	// Refuse before querying when the key is absent: nothing should be marked
	// failed just because the deployment is not configured yet.
	if (!isGeminiConfigured()) {
		result.missingKey = true;
		return result;
	}

	const rows = await db
		.select(getTableColumns(bookmarks))
		.from(bookmarks)
		// The owner's rows only: a friend's link goes to Gemini when they ask,
		// within their daily limit, and never because of a batch run.
		.innerJoin(user, eq(user.id, bookmarks.userId))
		.where(
			and(
				eq(bookmarks.enrichStatus, options.retryFailed ? "failed" : "pending"),
				isNull(bookmarks.archivedAt),
				eq(user.role, "owner"),
			),
		)
		.orderBy(asc(bookmarks.id))
		.limit(limit);

	const delayMs = options.delayMs ?? 0;
	for (let i = 0; i < rows.length; i++) {
		const bookmark = rows[i];
		const outcome = await enrichOne(bookmark);

		if (outcome.ok) {
			await db
				.update(bookmarks)
				.set({
					summary: outcome.summary,
					tags: outcome.tags,
					enrichStatus: "done",
					enrichedAt: new Date(),
				})
				.where(eq(bookmarks.id, bookmark.id));
			result.enriched++;
		} else if (outcome.reason === "rate_limit") {
			// Leave this row pending: the next run should pick it up again.
			result.rateLimited = true;
			break;
		} else if (outcome.reason === "missing_key") {
			result.missingKey = true;
			break;
		} else {
			console.warn(
				`[enrich] bookmark ${bookmark.id} failed: ${outcome.message}`,
			);
			await db
				.update(bookmarks)
				.set({ enrichStatus: "failed" })
				.where(eq(bookmarks.id, bookmark.id));
			result.failed++;
		}

		if (delayMs > 0 && i < rows.length - 1) await sleep(delayMs);
	}

	return result;
}

// Summarize and tag one bookmark. Never throws on expected problems (bad key,
// quota, blocked video, unreadable page): they come back as `ok: false` so the
// caller can decide whether to mark the row failed or leave it pending.
export async function enrichOne(bookmark: Bookmark): Promise<EnrichOutcome> {
	const key = process.env.GEMINI_API_KEY?.trim();
	if (!key) {
		return {
			ok: false,
			reason: "missing_key",
			message: "GEMINI_API_KEY is not set",
		};
	}
	const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
	const isYoutube = bookmark.kind === "youtube";

	let prompt: string;
	// Interactions API input: a list of typed content blocks, not `contents`/`parts`.
	const input: Record<string, unknown>[] = [];

	if (isYoutube) {
		// A `video` block with a YouTube `uri` is Gemini's built-in video
		// input: the model watches/listens to the public video. If the video
		// has no audio/captions it can still summarize from visuals.
		input.push({ type: "video", uri: bookmark.url });
		prompt = [
			INSTRUCTIONS,
			"",
			`Title: ${bookmark.title ?? "(unknown)"}`,
			bookmark.description ? `Channel: ${bookmark.description}` : "",
			"Summarize what the video actually says or shows.",
		]
			.filter(Boolean)
			.join("\n");
	} else {
		// An X page holds no post, only a "turn on JavaScript" notice: the
		// stored title and description are the post.
		const excerpt = xPostId(new URL(bookmark.url))
			? ""
			: (await fetchPageText(bookmark.url)).slice(0, MAX_EXCERPT_CHARS);
		const title = bookmark.title?.trim() ?? "";
		const host = hostnameOf(bookmark.url);
		// A fallback title equal to the hostname means scraping found nothing;
		// without a description or page text there is nothing real to summarize,
		// so don't ask the model to guess.
		const meaningfulTitle =
			title && title.toLowerCase().replace(/^www\./, "") !== host ? title : "";
		if (!excerpt && !bookmark.description && !meaningfulTitle) {
			return {
				ok: false,
				reason: "failed",
				message: "No readable title, description or page text",
			};
		}
		prompt = [
			INSTRUCTIONS,
			"",
			`URL: ${bookmark.url}`,
			meaningfulTitle ? `Title: ${meaningfulTitle}` : "",
			bookmark.description ? `Description: ${bookmark.description}` : "",
			excerpt ? `Page text (truncated):\n${excerpt}` : "",
		]
			.filter(Boolean)
			.join("\n");
	}
	input.push({ type: "text", text: prompt });

	const answer = await askGemini(
		key,
		model,
		input,
		{
			type: "object",
			properties: {
				summary: { type: "string" },
				tags: { type: "array", items: { type: "string" } },
			},
			required: ["summary", "tags"],
		},
		LLM_TIMEOUT_MS,
	);
	if (!answer.ok) return answer;
	const parsed = parseModelJson(answer.text);
	if (!parsed) {
		return {
			ok: false,
			reason: "failed",
			message: `Gemini returned no usable JSON: ${answer.text.slice(0, 200)}`,
		};
	}

	const summary = cleanSummary(parsed.summary);
	const tags = cleanTags(parsed.tags);
	if (!summary) {
		return { ok: false, reason: "failed", message: "Empty summary" };
	}
	return { ok: true, summary, tags };
}

// One stateless structured-output request. Also used to sort stashed tabs.
async function askGemini(
	key: string,
	model: string,
	input: Record<string, unknown>[],
	schema: Record<string, unknown>,
	timeoutMs: number,
): Promise<
	| { ok: true; text: string }
	| { ok: false; reason: "rate_limit" | "failed"; message: string }
> {
	let res: Response;
	try {
		res = await fetch(GEMINI_ENDPOINT, {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"x-goog-api-key": key,
				// Required by the structured-output examples; pins the request
				// shape used below.
				"Api-Revision": "2026-05-20",
			},
			body: JSON.stringify({
				model,
				input,
				// Structured output: the response must be JSON of exactly this
				// shape, so parsing is not a guess.
				response_format: {
					type: "text",
					mime_type: "application/json",
					schema,
				},
				// Stateless request that sends personal pages: do not store the
				// interaction server-side (free tier keeps stored ones 1 day).
				store: false,
			}),
			signal: AbortSignal.timeout(timeoutMs),
		});
	} catch (error) {
		return {
			ok: false,
			reason: "failed",
			message: error instanceof Error ? error.message : "Gemini request failed",
		};
	}

	if (res.status === 429) {
		return { ok: false, reason: "rate_limit", message: "Gemini rate limit" };
	}
	if (!res.ok) {
		const body = (await res.text().catch(() => "")).slice(0, 300);
		return {
			ok: false,
			reason: "failed",
			message: `Gemini HTTP ${res.status}: ${body}`,
		};
	}

	const json = (await res.json().catch(() => null)) as {
		steps?: { type?: string; content?: { type?: string; text?: string }[] }[];
	} | null;
	return { ok: true, text: extractOutputText(json) };
}

// Asks Gemini which collection each tab belongs in. `error` is shown on the
// stash page, so a bad key or a spent limit is not mistaken for "nothing fits".
// One stash costs a friend one of their daily credits, however many tabs.
export async function suggestCollections(
	userId: string,
	tabs: { url: string; title: string }[],
	folders: Folder[],
): Promise<
	| { suggestions: (string | undefined)[]; error: null }
	| { suggestions: null; error: string }
> {
	const none = (error: string) => ({ suggestions: null, error });
	const access = await getAccess(userId);
	if (!access?.aiEnabled) {
		return none("AI suggestions are not switched on for your account.");
	}
	const key = process.env.GEMINI_API_KEY?.trim();
	if (!key) return none("The server has no Gemini key.");
	if (
		access.role !== "owner" &&
		!(await takeAiCredit(userId, await dailyLimit(access)))
	) {
		return none("You have used today's AI limit. Try again tomorrow.");
	}

	const answer = await askGemini(
		key,
		process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL,
		[{ type: "text", text: stashPrompt(tabs, folders) }],
		{
			type: "object",
			properties: {
				items: {
					type: "array",
					items: {
						type: "object",
						properties: {
							tab: { type: "integer" },
							collection: { type: "string" },
						},
						required: ["tab", "collection"],
					},
				},
			},
			required: ["items"],
		},
		// Someone is watching this one.
		30_000,
	);
	if (!answer.ok) {
		console.warn(`[stash] no suggestions: ${answer.message}`);
		if (answer.reason === "rate_limit") {
			return none("Gemini's free limit was reached. Try again in a minute.");
		}
		return none(
			/API key not valid|API_KEY_INVALID/.test(answer.message)
				? "Google rejected the server's Gemini key."
				: "The AI did not answer.",
		);
	}
	const suggestions = readSuggestions(
		answer.text,
		tabs.length,
		folders.map((folder) => folder.name),
	);
	return suggestions
		? { suggestions, error: null }
		: none("The AI's answer could not be read.");
}

// Readable text of a normal page, using the same SSRF-safe fetcher and size
// cap as preview metadata. Best effort: any failure (paywall, timeout, PDF)
// returns "" so enrichment can still fall back to the stored title/description.
// Also used to estimate reading time (measure.server.ts).
export async function fetchPageText(url: string): Promise<string> {
	try {
		const res = await safeFetch(new URL(url), {
			headers: { "user-agent": BROWSER_UA, accept: "text/html" },
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		});
		const contentType = res.headers.get("content-type") ?? "";
		if (!res.ok || !contentType.includes("text/html")) {
			await res.body?.cancel();
			return "";
		}
		const html = await readTextLimited(res, MAX_HTML_BYTES);
		const $ = loadPage(html);
		if (!$) return "";
		// Chrome around the article is noise for the model and eats tokens.
		$(
			"script, style, noscript, nav, header, footer, aside, form, svg, iframe",
		).remove();

		// Prefer an article/main container when it has real text; many docs
		// sites put the content in a div, so fall back to the body.
		const candidates = [$("article").first(), $("main").first(), $("body")];
		let text = "";
		for (const node of candidates) {
			const value = node.text().replace(/\s+/g, " ").trim();
			if (value.length > text.length) text = value;
			if (text.length > 200) break;
		}
		if (!text) text = $.root().text().replace(/\s+/g, " ").trim();
		return text;
	} catch {
		return "";
	}
}

// The Interactions API returns an `output_text` convenience only in the SDKs;
// REST gives a `steps` timeline. The answer is the text blocks of the
// `model_output` step(s), skipping thoughts and tool/processing steps.
function extractOutputText(
	json: {
		steps?: { type?: string; content?: { type?: string; text?: string }[] }[];
	} | null,
): string {
	const parts: string[] = [];
	for (const step of json?.steps ?? []) {
		if (step.type !== "model_output") continue;
		for (const block of step.content ?? []) {
			if (block.type === "text" && typeof block.text === "string") {
				parts.push(block.text);
			}
		}
	}
	return parts.join("");
}

function parseModelJson(
	text: string,
): { summary?: unknown; tags?: unknown } | null {
	if (!text.trim()) return null;
	// The JSON mime type usually means bare JSON, but models occasionally wrap
	// it in a markdown fence; strip one if present before parsing.
	const cleaned = text
		.trim()
		.replace(/^```(?:json)?\s*/i, "")
		.replace(/\s*```$/, "");
	try {
		const value = JSON.parse(cleaned);
		return value && typeof value === "object"
			? (value as { summary?: unknown; tags?: unknown })
			: null;
	} catch {
		return null;
	}
}

function cleanSummary(value: unknown): string {
	if (typeof value !== "string") return "";
	return value.replace(/\s+/g, " ").trim().slice(0, 600);
}

function cleanTags(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	const seen = new Set<string>();
	const tags: string[] = [];
	for (const item of value) {
		if (typeof item !== "string") continue;
		const tag = item
			.trim()
			.replace(/^#+/, "")
			.toLowerCase()
			.replace(/\s+/g, " ")
			.slice(0, 30)
			// The cut can leave a trailing space, which the tag filter would trim
			// off and then never match.
			.trimEnd();
		if (!tag || seen.has(tag)) continue;
		seen.add(tag);
		tags.push(tag);
		if (tags.length === 5) break;
	}
	return tags;
}

function hostnameOf(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
	} catch {
		return "";
	}
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}
