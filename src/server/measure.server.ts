// How long one saved link takes, measured when it is first queued. Never
// throws: an unknown length must not stop anything.
import { readingSeconds, videoSeconds } from "#/lib/duration";
import { fetchPageText } from "./enrich.server";
import { BROWSER_UA } from "./metadata.server";
import { readTextLimited, safeFetch } from "./ssrf.server";
import { xPostId } from "./x-post.server";

const TIMEOUT_MS = 8000;
const MAX_BYTES = 2 * 1024 * 1024;
// Fewer words than this is a sign-in wall or an empty JavaScript shell.
const MIN_PAGE_WORDS = 100;

export async function measure(bookmark: {
	url: string;
	kind: string | null;
	description: string | null;
}): Promise<number | null> {
	try {
		const url = new URL(bookmark.url);
		if (bookmark.kind === "youtube") {
			// The cookie skips the consent page YouTube serves to EU servers.
			const res = await safeFetch(url, {
				headers: { "user-agent": BROWSER_UA, cookie: "SOCS=CAI" },
				signal: AbortSignal.timeout(TIMEOUT_MS),
			});
			return videoSeconds(await readTextLimited(res, MAX_BYTES));
		}
		// An X post is already stored whole, and its page holds nothing.
		if (xPostId(url)) return readingSeconds(bookmark.description ?? "");
		const text = await fetchPageText(bookmark.url);
		return text.split(" ").length < MIN_PAGE_WORDS
			? null
			: readingSeconds(text);
	} catch {
		return null;
	}
}
