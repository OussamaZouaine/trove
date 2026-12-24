// X (Twitter) posts. Their pages reach a server as an empty shell titled "X",
// so the author and text come from X's own embed (oEmbed) endpoint instead.
// It gives no picture: the card falls back to its colour tile with the title.
import { loadPage } from "./page-parse.server";

const TIMEOUT_MS = 8000;
const MAX_TITLE = 140;

// The numeric id of a post link, or null for anything else (profiles, search).
export function xPostId(url: URL): string | null {
	const host = url.hostname.replace(/^(www\.|mobile\.)/, "");
	if (host !== "x.com" && host !== "twitter.com") return null;
	return url.pathname.match(/\/status\/(\d+)/)?.[1] ?? null;
}

// Turns the endpoint's JSON into card text. Null when it holds no post.
export function readXPost(json: { author_name?: string; html?: string }) {
	const $ = loadPage(json.html ?? "");
	const post = $?.("blockquote p").first();
	if (!$ || !post?.length) return null;

	post.find("br").replaceWith(" ");
	// The link X appends for attached media is noise in a title.
	post
		.find("a")
		.filter((_, a) => $(a).text().startsWith("pic.twitter.com/"))
		.remove();
	const text = post.text().replace(/\s+/g, " ").trim();
	const author = json.author_name?.trim() ?? "";
	// A post that is only a picture or video has no text left.
	const title = [author, text].filter(Boolean).join(": ");
	if (!title) return null;

	return {
		title:
			title.length > MAX_TITLE
				? `${title.slice(0, MAX_TITLE - 1).trimEnd()}…`
				: title,
		description: text || null,
	};
}

// Never throws; a deleted or private post is just "nothing to read".
export async function fetchXPost(id: string) {
	const endpoint = new URL("https://publish.x.com/oembed");
	// Rebuilt from the id, so suffixes like /photo/1 don't matter.
	endpoint.searchParams.set("url", `https://x.com/i/status/${id}`);
	endpoint.searchParams.set("omit_script", "true");
	endpoint.searchParams.set("dnt", "true");
	try {
		const res = await fetch(endpoint, {
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		return res.ok ? readXPost(await res.json()) : null;
	} catch {
		return null;
	}
}
