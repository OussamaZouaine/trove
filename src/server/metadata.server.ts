// Phase 2: turn a raw URL into the data needed to show a preview card.
//
// This is a plain server-side module, not a server function: it is only called
// from other server code (`addBookmark`), never from the browser, so it needs
// no endpoint. Keeping it separate keeps `bookmarks.ts` focused on the database.
import { loadPage } from "./page-parse.server";
import { readTextLimited, safeFetch } from "./ssrf.server";
import { fetchXPost, xPostId } from "./x-post.server";

export type Metadata = {
	kind: "youtube" | "link";
	title: string | null;
	description: string | null;
	image: string | null;
	embedUrl: string | null;
};

// Many sites answer the default fetch user agent with a 403 or a bot-wall
// page, so we present ourselves as a regular desktop browser. Exported for
// the enrichment fetcher (enrich.server.ts), which hits the same sites again.
export const BROWSER_UA =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

// Never let a slow site hang the "Add" button forever.
const TIMEOUT_MS = 8000;

// Stop reading a page after 2 MB. The tags we want are in the <head>, near the
// top, so more than this is just wasted memory (or an attempt to exhaust it).
const MAX_HTML_BYTES = 2 * 1024 * 1024;

// Entry point. It must NEVER throw: failing to read a preview should not
// prevent saving the link, so every error path ends in `fallbackMetadata`.
export async function getMetadata(rawUrl: string): Promise<Metadata> {
	const url = new URL(rawUrl);

	const videoId = getYoutubeId(url);
	if (videoId) {
		return getYoutubeMetadata(url, videoId);
	}
	const postId = xPostId(url);
	if (postId) {
		const post = await fetchXPost(postId);
		return { ...fallbackMetadata(url), ...post };
	}
	return getLinkMetadata(url);
}

// Supports https://www.youtube.com/watch?v=ID and https://youtu.be/ID
export function getYoutubeId(url: URL): string | null {
	const host = url.hostname.replace(/^(www\.|m\.)/, "");
	if (host === "youtu.be") {
		// The id is the first path segment: /ID
		return url.pathname.split("/")[1] || null;
	}
	if (host === "youtube.com" && url.pathname === "/watch") {
		return url.searchParams.get("v");
	}
	return null;
}

// Metadata built from the URL alone, with no network call. Used by the bulk
// import: fetching a preview for hundreds of links in one request would take
// minutes, so imported rows keep the title from the file and get the same
// id/hostname-derived thumbnail and favicon that the fetching path falls back to.
export function getOfflineMetadata(
	rawUrl: string,
	title: string | null,
): Metadata {
	const url = new URL(rawUrl);
	const videoId = getYoutubeId(url);
	if (videoId) {
		return {
			kind: "youtube",
			title: title ?? url.hostname,
			description: null,
			image: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
			embedUrl: `https://www.youtube.com/embed/${videoId}`,
		};
	}
	return { ...fallbackMetadata(url), title: title ?? url.hostname };
}

// YouTube pages are heavy and scrape-hostile, so we use its public oEmbed
// endpoint (a small JSON API meant for exactly this) for title and author.
// The thumbnail and embed URLs follow a fixed pattern from the video id, so
// even if oEmbed fails the card still gets an image and a player.
async function getYoutubeMetadata(url: URL, id: string): Promise<Metadata> {
	let title: string | null = null;
	let author: string | null = null;

	try {
		const oembed = new URL("https://www.youtube.com/oembed");
		oembed.searchParams.set("url", url.toString());
		oembed.searchParams.set("format", "json");

		const res = await fetch(oembed, {
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (res.ok) {
			const json = (await res.json()) as {
				title?: string;
				author_name?: string;
			};
			title = clean(json.title);
			author = clean(json.author_name);
		}
	} catch {
		// Ignore: we still have the id-based fields below.
	}

	return {
		kind: "youtube",
		title: title ?? url.hostname,
		// There is no description in oEmbed, so the channel name fills that slot.
		description: author,
		image: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
		embedUrl: `https://www.youtube.com/embed/${id}`,
	};
}

// Any other site: download the HTML and read the Open Graph tags (the
// <meta property="og:..."> tags sites publish for link previews in chat apps).
async function getLinkMetadata(url: URL): Promise<Metadata> {
	try {
		// `safeFetch` instead of `fetch`: it refuses private addresses, including
		// ones reached through redirects (see ssrf.server.ts).
		const res = await safeFetch(url, {
			headers: { "user-agent": BROWSER_UA, accept: "text/html" },
			// `AbortSignal.timeout` aborts the request after N ms.
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		const contentType = res.headers.get("content-type") ?? "";
		// A PDF or image URL has nothing to parse; use the fallback instead.
		if (!res.ok || !contentType.includes("text/html")) {
			return fallbackMetadata(url);
		}

		const $ = loadPage(await readTextLimited(res, MAX_HTML_BYTES));
		if (!$) return fallbackMetadata(url);
		// Prefer the og: tags, fall back to the plain HTML equivalents.
		const meta = (selector: string) => clean($(selector).attr("content"));

		const title = meta('meta[property="og:title"]') ?? clean($("title").text());
		const description =
			meta('meta[property="og:description"]') ??
			meta('meta[name="description"]');
		const rawImage = meta('meta[property="og:image"]');

		// Nothing useful found (for example a JS-only page): use the fallback.
		if (!title && !description && !rawImage) {
			return fallbackMetadata(url);
		}

		return {
			kind: "link",
			title: title ?? url.hostname,
			description,
			// og:image is often relative ("/img/cover.png"). Resolve it against
			// the final URL (`res.url`, after redirects), not the one we were given.
			image: rawImage ? resolveUrl(rawImage, res.url) : faviconFor(url),
			embedUrl: null,
		};
	} catch {
		// Network error, timeout, invalid HTML: all handled the same way.
		return fallbackMetadata(url);
	}
}

// Used whenever scraping fails: the bookmark is still saved with the
// hostname as title and the site's favicon as image.
function fallbackMetadata(url: URL): Metadata {
	return {
		kind: "link",
		title: url.hostname,
		description: null,
		image: faviconFor(url),
		embedUrl: null,
	};
}

// Google's favicon service returns a decent icon for any domain.
export function faviconFor(url: URL): string {
	return `https://www.google.com/s2/favicons?domain=${url.hostname}&sz=128`;
}

// Resolve a possibly-relative URL; returns null if it is not a valid URL.
function resolveUrl(value: string, base: string): string | null {
	try {
		return new URL(value, base).toString();
	} catch {
		return null;
	}
}

// Trim, and turn empty strings into null so "no value" has a single shape.
function clean(value: string | undefined): string | null {
	const trimmed = value?.trim();
	return trimmed ? trimmed : null;
}
