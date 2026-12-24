// Parse a browser bookmarks export into a clean list of links.
//
// Chrome, Firefox, Edge and Safari all export the same legacy "Netscape
// bookmark file": a loose HTML document where every bookmark is an <A HREF>
// inside nested <DL>/<DT> lists, and each folder is an <H3> followed by its
// <DL>. It is read here in one pass, NOT with an HTML parser: building a
// document tree gets quadratically slower with nesting, so a 0.4 MB file made
// to be deep froze the whole server for 48 seconds. Every step below must stay
// linear in the size of the file.
//
// This is a pure function (string in, array out, no database or network), which
// keeps it easy to reason about and to test on its own.
import { decodeHTML } from "entities";
import { UserError } from "./errors";
import { normalizeUrl } from "./url";

// Far above a real library (a heavy one is ~20,000 links).
const MAX_LINKS = 50_000;
// Each folder becomes a collection; links in later folders are kept, unfiled.
const MAX_FOLDERS = 500;
// The database's unique index on URLs rejects very long ones, which would fail
// the whole import.
const MAX_URL = 2000;
const MAX_TITLE = 500;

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

// One of the three tags that matter, with its attributes. Quoted values may
// hold ">". The parts cannot match the same text two ways, so a broken tag
// fails quickly instead of backtracking.
const TAG =
	/^(\/?)(a|h3|dl)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*\/?>/i;
const HREF = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i;

const text = (raw: string) => decodeHTML(raw).replace(/\s+/g, " ").trim();

export function parseBookmarksHtml(html: string): ParseResult {
	const seen = new Set<string>();
	const folders = new Set<string>();
	const bookmarks: ParsedBookmark[] = [];
	let found = 0;
	let invalid = 0;
	let duplicates = 0;

	// The folder of each list we are inside, and the heading waiting for its
	// list. Collections are flat, so only the innermost folder counts.
	const lists: (string | null)[] = [];
	let heading: string | null = null;

	// Walk from one "<" to the next: a tag, then the text that follows it.
	let next = html.indexOf("<");
	while (next !== -1) {
		const start = next + 1;
		next = html.indexOf("<", start);
		const piece = html.slice(start, next === -1 ? html.length : next);
		const match = TAG.exec(piece);
		if (!match) continue;
		const [tag, closing, name, attributes] = match;
		const after = piece.slice(tag.length);

		if (name.toLowerCase() === "dl") {
			if (closing) lists.pop();
			else {
				lists.push(heading);
				heading = null;
			}
			continue;
		}
		if (closing) continue;
		if (name.toLowerCase() === "h3") {
			const title = text(after).slice(0, MAX_FOLDER_NAME);
			heading =
				title && !BROWSER_FOLDERS.has(title.toLowerCase()) ? title : null;
			continue;
		}

		const href = HREF.exec(attributes);
		if (!href) continue;
		if (++found > MAX_LINKS) {
			throw new UserError(
				`That file has more than ${MAX_LINKS.toLocaleString("en-US")} links. Split it and import the parts.`,
			);
		}
		const raw = decodeHTML(href[1] ?? href[2] ?? href[3] ?? "").trim();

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
			if (url.length > MAX_URL) throw new Error();
		} catch {
			invalid++;
			continue;
		}

		if (seen.has(url)) {
			duplicates++;
			continue;
		}
		seen.add(url);

		let folder = lists.at(-1) ?? null;
		if (folder && !folders.has(folder)) {
			if (folders.size < MAX_FOLDERS) folders.add(folder);
			else folder = null;
		}
		bookmarks.push({
			url,
			title: text(after).slice(0, MAX_TITLE) || null,
			folder,
		});
	}

	return { bookmarks, found, invalid, duplicates };
}
