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

export type ParsedBookmark = { url: string; title: string | null };

export type ParseResult = {
	// Unique, normalized http(s) links, in file order.
	bookmarks: ParsedBookmark[];
	// Every <a href> in the file, valid or not (so the UI can say "found N").
	found: number;
	// Links we refused: not http(s), such as `javascript:`, `place:` or `file:`.
	invalid: number;
	// Repeats inside the file itself (the same link filed under two folders).
	duplicates: number;
};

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
		bookmarks.push({ url, title: $(el).text().trim() || null });
	});

	return { bookmarks, found, invalid, duplicates };
}
