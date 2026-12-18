// Export everything as a browser-style bookmarks file (the same "Netscape
// bookmark" HTML that Chrome, Firefox, Edge and Safari export and import, and
// that Trove's own Import page reads). Collections become folders, so
// export -> import gives the same board back.
import { createServerFn } from "@tanstack/react-start";
import { asc } from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks, collections } from "#/db/schema.server";
import { authMiddleware } from "./auth";
import { guard } from "./errors";

type Row = { url: string; title: string | null; createdAt: Date };

// Text goes into HTML, so the four characters that mean something there are
// escaped. Titles are scraped from other people's pages: never trust them.
function escapeHtml(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");
}

// One bookmark line. ADD_DATE is a Unix timestamp in seconds, as browsers write it.
function link(row: Row, indent: string): string {
	const added = Math.floor(row.createdAt.getTime() / 1000);
	return `${indent}<DT><A HREF="${escapeHtml(row.url)}" ADD_DATE="${added}">${escapeHtml(row.title ?? row.url)}</A>`;
}

// Pure function (rows in, string out): no database, so it is easy to test and
// to reason about. Folders first, in the order given, then links with no
// collection at the top level.
export function buildBookmarksHtml(
	folders: { name: string; items: Row[] }[],
	loose: Row[],
): string {
	const lines = [
		"<!DOCTYPE NETSCAPE-Bookmark-file-1>",
		'<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
		"<TITLE>Bookmarks</TITLE>",
		"<H1>Bookmarks</H1>",
		"<DL><p>",
	];
	for (const folder of folders) {
		lines.push(`    <DT><H3>${escapeHtml(folder.name)}</H3>`, "    <DL><p>");
		for (const item of folder.items) lines.push(link(item, "        "));
		lines.push("    </DL><p>");
	}
	for (const item of loose) lines.push(link(item, "    "));
	lines.push("</DL><p>", "");
	return lines.join("\n");
}

// Returns the file's text; the browser turns it into a download (see
// settings.tsx). One query for each table instead of one per collection.
export const exportBookmarks = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(() =>
		guard(async () => {
			const [allCollections, rows] = await Promise.all([
				db
					.select({ id: collections.id, name: collections.name })
					.from(collections)
					.orderBy(asc(collections.name)),
				db
					.select({
						url: bookmarks.url,
						title: bookmarks.title,
						createdAt: bookmarks.createdAt,
						collectionId: bookmarks.collectionId,
					})
					.from(bookmarks)
					// Oldest first: re-importing keeps the original order.
					.orderBy(asc(bookmarks.id)),
			]);

			const byCollection = new Map<number, Row[]>();
			const loose: Row[] = [];
			for (const row of rows) {
				if (row.collectionId === null) loose.push(row);
				else {
					const list = byCollection.get(row.collectionId) ?? [];
					list.push(row);
					byCollection.set(row.collectionId, list);
				}
			}

			const folders = allCollections
				.map((c) => ({ name: c.name, items: byCollection.get(c.id) ?? [] }))
				// An empty folder carries no bookmarks, so it is left out.
				.filter((f) => f.items.length > 0);

			return {
				html: buildBookmarksHtml(folders, loose),
				count: rows.length,
			};
		}),
	);
