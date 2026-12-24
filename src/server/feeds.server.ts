// Following channels and blogs, and reading their feeds. Server-only; the
// server functions are in `edition.ts`. Every query filters on `userId`.
import { and, asc, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "#/db/index.server";
import { feedItems, follows } from "#/db/schema.server";
import { UserError } from "./errors";
import { type Feed, parseFeed } from "./feed-parse.server";
import { measure } from "./measure.server";
import { BROWSER_UA } from "./metadata.server";
import { loadPage } from "./page-parse.server";
import { takeSlot } from "./rate-limit.server";
import { readTextLimited, safeFetch } from "./ssrf.server";
import { MAX_URL, withProtocol } from "./url";

const TIMEOUT_MS = 8000;
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_FOLLOWS = 50;
// A feed is read again when the edition is opened this long after the last time.
const STALE_MS = 60 * 60_000;
// Older posts are not news.
const FRESH_MS = 30 * 86_400_000;
// Video lengths looked up per refresh without an API key (one page each).
const MAX_MEASURED = 12;

const YOUTUBE_FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=";

async function fetchText(url: string) {
	const res = await safeFetch(new URL(url), {
		// The cookie skips the consent page YouTube serves to EU servers.
		headers: { "user-agent": BROWSER_UA, cookie: "SOCS=CAI" },
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!res.ok) {
		await res.body?.cancel();
		throw new Error(`HTTP ${res.status}`);
	}
	return { text: await readTextLimited(res, MAX_BYTES), url: res.url || url };
}

// YouTube's Data API, used when `YOUTUBE_API_KEY` is set: YouTube refuses page
// lookups from hosted servers. Null when there is no key or it failed.
async function youtubeApi<T>(
	path: string,
	params: Record<string, string>,
): Promise<T | null> {
	const key = process.env.YOUTUBE_API_KEY;
	if (!key) return null;
	const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
	url.search = new URLSearchParams(params).toString();
	try {
		const res = await fetch(url, {
			// A header, so the key never shows up in a logged URL.
			headers: { "x-goog-api-key": key },
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		return res.ok ? ((await res.json()) as T) : null;
	} catch {
		return null;
	}
}

// A YouTube channel has a feed, but its address needs the channel's id, which
// a "@name" link does not carry.
async function youtubeFeedUrl(url: URL) {
	const direct = url.pathname.match(/^\/channel\/(UC[\w-]{22})/)?.[1];
	if (direct) return YOUTUBE_FEED + direct;
	const handle = url.pathname.match(/^\/(@[^/]+)/)?.[1];
	if (handle) {
		const found = await youtubeApi<{ items?: { id: string }[] }>("channels", {
			part: "id",
			forHandle: decodeURIComponent(handle),
		});
		if (found?.items?.[0]) return YOUTUBE_FEED + found.items[0].id;
	}
	const { text } = await fetchText(url.toString());
	// A channel page names its own feed; a video page names its channel.
	const id =
		text.match(/channel_id=(UC[\w-]{22})/)?.[1] ??
		text.match(/"(?:externalId|channelId)":"(UC[\w-]{22})"/)?.[1];
	return id ? YOUTUBE_FEED + id : null;
}

// The feed behind a pasted address: the address itself, the one the page
// advertises, or `/feed` (Substack, WordPress and most blogs).
export async function findFeed(
	input: string,
): Promise<{ url: string; feed: Feed } | null> {
	let start: URL;
	try {
		start = new URL(withProtocol(input));
	} catch {
		return null;
	}
	if (start.protocol !== "http:" && start.protocol !== "https:") return null;

	const read = async (address: string) => {
		try {
			const { text, url } = await fetchText(address);
			return { text, url, feed: parseFeed(text, url) };
		} catch {
			return null;
		}
	};

	const host = start.hostname.replace(/^(www\.|m\.)/, "");
	if (host === "youtube.com" && start.pathname !== "/feeds/videos.xml") {
		const address = await youtubeFeedUrl(start).catch(() => null);
		const found = address ? await read(address) : null;
		return address && found?.feed ? { url: address, feed: found.feed } : null;
	}

	const first = await read(start.toString());
	if (first?.feed) return { url: start.toString(), feed: first.feed };

	const $ = first ? loadPage(first.text) : null;
	const advertised = $?.(
		'link[rel="alternate"][type="application/rss+xml"], link[rel="alternate"][type="application/atom+xml"]',
	)
		.first()
		.attr("href");
	const base = first?.url ?? start.toString();
	for (const candidate of [advertised, "/feed"]) {
		if (!candidate) continue;
		const address = new URL(candidate, base).toString();
		const found = await read(address);
		if (found?.feed) return { url: address, feed: found.feed };
	}
	return null;
}

// Seconds for each video link whose length can be found.
async function videoLengths(urls: string[]) {
	const ids = new Map<string, string>();
	for (const url of urls) {
		const parsed = new URL(url);
		const id = parsed.searchParams.get("v");
		if (parsed.hostname.endsWith("youtube.com") && id) ids.set(id, url);
	}
	const lengths = new Map<string, number>();
	if (ids.size === 0) return lengths;

	const found = await youtubeApi<{
		items?: { id: string; contentDetails: { duration: string } }[];
	}>("videos", {
		part: "contentDetails",
		id: [...ids.keys()].slice(0, 50).join(","),
	});
	if (found) {
		for (const video of found.items ?? []) {
			// ISO 8601, such as "PT1H2M3S".
			const [, h, m, s] =
				video.contentDetails.duration.match(
					/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/,
				) ?? [];
			const seconds =
				Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0);
			const url = ids.get(video.id);
			if (url && seconds) lengths.set(url, seconds);
		}
		return lengths;
	}
	// A few at a time: each page is over a megabyte, and asking for them all at
	// once made some time out.
	const pages = [...ids.values()].slice(0, MAX_MEASURED);
	for (let i = 0; i < pages.length; i += 4) {
		await Promise.all(
			pages.slice(i, i + 4).map(async (url) => {
				const seconds = await measure({
					url,
					kind: "youtube",
					description: null,
				});
				if (seconds) lengths.set(url, seconds);
			}),
		);
	}
	return lengths;
}

async function storeItems(userId: string, followId: number, feed: Feed) {
	const since = Date.now() - FRESH_MS;
	const rows = feed.items
		.filter((item) => item.url.length <= MAX_URL)
		.map((item) => ({
			...item,
			publishedAt: item.publishedAt ?? new Date(),
			userId,
			followId,
		}))
		.filter((item) => item.publishedAt.getTime() > since);
	if (rows.length === 0) return;
	await db.insert(feedItems).values(rows).onConflictDoNothing();

	// Every video still without a length, so a failed lookup is tried again.
	const unmeasured = await db
		.select({ url: feedItems.url })
		.from(feedItems)
		.where(
			and(eq(feedItems.followId, followId), isNull(feedItems.durationSeconds)),
		)
		.orderBy(desc(feedItems.publishedAt));
	const lengths = await videoLengths(unmeasured.map((row) => row.url));
	for (const [url, durationSeconds] of lengths) {
		await db
			.update(feedItems)
			.set({ durationSeconds })
			.where(and(eq(feedItems.followId, followId), eq(feedItems.url, url)));
	}
}

export function listFollows(userId: string) {
	return db
		.select({
			id: follows.id,
			title: follows.title,
			siteUrl: follows.siteUrl,
			failed: follows.failed,
		})
		.from(follows)
		.where(eq(follows.userId, userId))
		.orderBy(asc(follows.id));
}

export async function addFollow(userId: string, input: string) {
	takeSlot("follow", userId);
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(follows)
		.where(eq(follows.userId, userId));
	if (count >= MAX_FOLLOWS) {
		throw new UserError(`You can follow up to ${MAX_FOLLOWS}`);
	}

	const found = await findFeed(input);
	if (!found || found.url.length > MAX_URL) {
		throw new UserError(
			"No feed found there. Try a YouTube channel, a Substack or a blog address.",
		);
	}
	const title = found.feed.title ?? new URL(found.url).hostname;
	const [row] = await db
		.insert(follows)
		.values({
			userId,
			url: found.url,
			siteUrl: found.feed.siteUrl,
			title,
			fetchedAt: new Date(),
		})
		.onConflictDoNothing()
		.returning();
	if (!row) throw new UserError(`You already follow ${title}`);
	await storeItems(userId, row.id, found.feed);
	return { id: row.id, title };
}

export async function removeFollow(userId: string, id: number) {
	await db
		.delete(follows)
		.where(and(eq(follows.id, id), eq(follows.userId, userId)));
}

// Reads this person's stale feeds. A feed that fails is marked and left for the
// next hour; it never breaks the page.
export async function refreshFeeds(userId: string) {
	const now = new Date();
	// Claimed before fetching, so two tabs don't read the same feed twice.
	const stale = await db
		.update(follows)
		.set({ fetchedAt: now })
		.where(
			and(
				eq(follows.userId, userId),
				or(
					isNull(follows.fetchedAt),
					lt(follows.fetchedAt, new Date(now.getTime() - STALE_MS)),
				),
			),
		)
		.returning();

	const results = await Promise.all(
		stale.map(async (follow) => {
			try {
				const { text, url } = await fetchText(follow.url);
				const feed = parseFeed(text, url);
				if (!feed) return { id: follow.id, failed: true };
				await storeItems(userId, follow.id, feed);
				return { id: follow.id, failed: false };
			} catch {
				return { id: follow.id, failed: true };
			}
		}),
	);
	for (const failed of [true, false]) {
		const ids = results.filter((r) => r.failed === failed).map((r) => r.id);
		if (ids.length === 0) continue;
		await db
			.update(follows)
			.set({ failed })
			.where(and(eq(follows.userId, userId), inArray(follows.id, ids)));
	}
}
