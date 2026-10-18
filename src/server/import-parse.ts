// Parse a browser bookmarks export into a clean list of links.
//
// Chrome, Firefox, Edge and Safari all export the same legacy "Netscape
// bookmark file": a loose HTML document where every bookmark is an <A HREF>
// inside nested <DL>/<DT> lists. It is not well-formed XML, so a forgiving HTML
// parser (cheerio, already used for link previews) is the right tool.
//
// This is a pure function (string in, array out, no database or network), which
// keeps it easy to reason about and to test on its own.
import * as cheerio from "cheerio";
import { normalizeUrl } from "./url";

export type ParsedBookmark = {
	url: string;
	title: string | null;
	// Name of the folder the bookmark was filed in, or null when it sat in a
	// browser root (toolbar, "Other bookmarks") or outside any folder.
	folder: string | null;
};

export type ParseResult = {
	// Unique, normalized http(s) links, in file order.
	bookmarks: ParsedBookmark[];
	// Every <a href> in the file, valid or not (so the UI can say "found N").
	found: number;
	// Links we refused: not http(s), such as `javascript:`, `place:` or `file:`.
	invalid: number;
	// Repeats inside the file itself (the same link filed under two folders; the
	// first folder wins).
	duplicates: number;
};

// Folders every browser creates by itself. They say where the bookmarks live in
// that browser, not what they are about, so they don't become collections.
// Compared lowercase; covers Chrome, Edge, Firefox and Zen exports.
const BROWSER_FOLDERS = new Set([
	"bookmarks",
	"bookmarks bar",
	"bookmarks toolbar",
	"bookmarks menu",
	"toolbar",
	"other bookmarks",
	"other favorites",
	"mobile bookmarks",
	"favorites bar",
	"mozilla firefox",
	"imported from firefox",
	"imported from chrome",
	"imported",
]);

// Collection names are capped at 60 characters (see collections.ts).
const MAX_FOLDER_NAME = 60;

// The folder name a bookmark belongs to. In the file the folder is
// `<DT><H3>Name</H3><DL> ...bookmarks... </DL>`: the H3 is the heading that sits
// right before the list holding the link. We walk up from the link to its
// nearest list and read that heading. Collections are flat, so for nested
// folders only the innermost named folder counts; a bookmark whose innermost
// folder is a browser root has no folder.
function folderOf(
	$: cheerio.CheerioAPI,
	el: Parameters<typeof $>[0],
): string | null {
	const list = $(el).closest("dl");
	// parse5 (cheerio's parser) may put the <dl> inside the <dt> next to the H3,
	// or right after it; check both.
	const heading = list.prevAll("h3").first().length
		? list.prevAll("h3").first()
		: list.parent().children("h3").first();
	const name = heading.text().trim().replace(/\s+/g, " ");
	if (!name || BROWSER_FOLDERS.has(name.toLowerCase())) return null;
	return name.slice(0, MAX_FOLDER_NAME);
}

export function parseBookmarksHtml(html: string): ParseResult {
	const $ = cheerio.load(html);
	const seen = new Set<string>();
	const bookmarks: ParsedBookmark[] = [];
	let found = 0;
	let invalid = 0;
	let duplicates = 0;

	$("a[href]").each((_, el) => {
		found++;
		const raw = ($(el).attr("href") ?? "").trim();

		// Same rule as `addBookmark`: only http(s) is accepted. Browsers export
		// `javascript:` bookmarklets and `place:` queries too, and a saved
		// `javascript:` link rendered in an <a> would be an XSS hole.
		// `withProtocol` is NOT applied: an export always has full URLs, so a
		// value without a scheme is junk here, not something to guess at.
		let url: string;
		try {
			const { protocol } = new URL(raw);
			if (protocol !== "http:" && protocol !== "https:") throw new Error();
			url = normalizeUrl(raw);
		} catch {
			invalid++;
			return;
		}

		if (seen.has(url)) {
			duplicates++;
			return;
		}
		seen.add(url);
		bookmarks.push({
			url,
			title: $(el).text().trim() || null,
			folder: folderOf($, el),
		});
	});

	return { bookmarks, found, invalid, duplicates };
}
