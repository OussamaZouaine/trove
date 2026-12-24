// Loads a fetched web page with cheerio, unless it is nested absurdly deep.
// Anyone who can save a link chooses what gets parsed here, and cheerio's
// selectors get quadratically slower with depth (the `domutils` advisories): a
// 0.4 MB page of nested tags kept the server busy for 39 seconds.
import * as cheerio from "cheerio";

// The same selectors are also quadratic in the NUMBER of elements (60,000 empty
// tags took 23 s), and parsing 2 MB of broken tags takes seconds. So only the
// start of a page is read, which holds its meta tags and the article text.
const MAX_TAGS = 20_000;

function firstTags(html: string): string {
	let at = -1;
	for (let tags = 0; tags <= MAX_TAGS; tags++) {
		at = html.indexOf("<", at + 1);
		if (at === -1) return html;
	}
	return html.slice(0, at);
}

// Real pages stay under a few dozen levels.
const MAX_DEPTH = 500;

// What a link card shows, as the page declares it. Some sites (MDN) write the
// Open Graph tags with `name` instead of `property`, and inline SVGs have their
// own <title> elements, so only the first one is the page's.
export function previewTags($: cheerio.CheerioAPI) {
	const meta = (...selectors: string[]) => {
		for (const selector of selectors) {
			const value = $(selector).attr("content")?.trim();
			if (value) return value;
		}
		return null;
	};
	const og = (key: string) => [
		`meta[property="og:${key}"]`,
		`meta[name="og:${key}"]`,
	];
	return {
		title: meta(...og("title")) ?? ($("title").first().text().trim() || null),
		description: meta(...og("description"), 'meta[name="description"]'),
		image: meta(...og("image")),
	};
}

// Null when the page is too deep to read; callers treat it like any page with
// nothing readable. Parsing is quick, so the check runs on the parsed tree.
export function loadPage(html: string) {
	const $ = cheerio.load(firstTags(html));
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
