// Loads a fetched web page with cheerio, unless it is nested absurdly deep.
// Anyone who can save a link chooses what gets parsed here, and cheerio's
// selectors get quadratically slower with depth (the `domutils` advisories): a
// 0.4 MB page of nested tags kept the server busy for 39 seconds.
import * as cheerio from "cheerio";

// Real pages stay under a few dozen levels.
const MAX_DEPTH = 500;

// Null when the page is too deep to read; callers treat it like any page with
// nothing readable. Parsing is quick, so the check runs on the parsed tree.
export function loadPage(html: string) {
	const $ = cheerio.load(html);
	// A stack of our own: recursion would overflow on the very pages we look for.
	const queue = $.root()
		.toArray()
		.map((node) => ({ node: node as { children?: unknown[] }, depth: 0 }));
	for (let item = queue.pop(); item; item = queue.pop()) {
		if (item.depth > MAX_DEPTH) return null;
		for (const child of item.node.children ?? []) {
			queue.push({
				node: child as { children?: unknown[] },
				depth: item.depth + 1,
			});
		}
	}
	return $;
}
