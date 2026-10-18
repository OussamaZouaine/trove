// Bulk import of a browser bookmarks export. The file is parsed in
// `import-parse.ts`; this module is the server function that saves the result.
import { createServerFn } from "@tanstack/react-start";
import { inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import { bookmarks, collections } from "#/db/schema";
import { guard, parseInput, UserError } from "./errors";
import { parseBookmarksHtml } from "./import-parse";
import { getOfflineMetadata } from "./metadata";

// The browser sends the file's text as one JSON string. Each bookmark costs
// ~200 bytes (more with embedded base64 icons), so a 19,000-link Zen export is
// ~6.6 MB. 20 MB leaves room for big libraries while still stopping someone
// from posting something huge to make the server parse it.
const MAX_FILE_CHARS = 20_000_000;

const importSchema = z.object({
	html: z.string().max(MAX_FILE_CHARS, "That file is too large to import"),
	// Put each bookmark in a collection named after its folder in the file.
	useFolders: z.boolean().default(false),
});

// Rows per INSERT. Postgres allows ~65k bind parameters per statement and each
// row uses 8, so 500 rows is far inside the limit while still being 1 query
// per 500 links instead of 1 per link.
const CHUNK = 500;

export const importBookmarks = createServerFn({ method: "POST" })
	.validator((input: unknown) => parseInput(importSchema, input))
	.handler(({ data }) =>
		guard(async () => {
			const parsed = parseBookmarksHtml(data.html);
			if (parsed.found === 0) {
				// Most likely the wrong file (a .html page that isn't a bookmarks export).
				throw new UserError("No bookmarks found in that file");
			}

			// Folder name -> collection id. Created first so every bookmark row can
			// carry its `collectionId` in the same INSERT. Empty when not mapping.
			const collectionIds = new Map<string, number>();
			if (data.useFolders) {
				const names = [
					...new Set(
						parsed.bookmarks.flatMap((b) => (b.folder ? [b.folder] : [])),
					),
				];
				if (names.length > 0) {
					// Folders that already exist as collections are reused (a re-import
					// or a second browser with the same folder names merges into them).
					// `onConflictDoNothing` skips those, then one SELECT reads every id.
					await db
						.insert(collections)
						.values(names.map((name) => ({ name })))
						.onConflictDoNothing({ target: collections.name });
					const found = await db
						.select({ id: collections.id, name: collections.name })
						.from(collections)
						.where(inArray(collections.name, names));
					for (const c of found) collectionIds.set(c.name, c.id);
				}
			}

			const rows = parsed.bookmarks.map((b) => ({
				url: b.url,
				...getOfflineMetadata(b.url, b.title),
				collectionId: b.folder ? (collectionIds.get(b.folder) ?? null) : null,
			}));

			let imported = 0;
			// Already-saved links that got filed into a collection by this import.
			let filed = 0;
			for (let i = 0; i < rows.length; i += CHUNK) {
				const chunk = rows.slice(i, i + CHUNK);

				// Which of these links are already on the board? Read first so we can
				// tell "new" from "already saved" (an upsert can't report that cleanly).
				const existing = new Map(
					(
						await db
							.select({
								url: bookmarks.url,
								collectionId: bookmarks.collectionId,
							})
							.from(bookmarks)
							.where(
								inArray(
									bookmarks.url,
									chunk.map((r) => r.url),
								),
							)
					).map((r) => [r.url, r.collectionId]),
				);

				const query = db.insert(bookmarks).values(chunk);
				if (data.useFolders) {
					// A link you saved earlier keeps its data, but if it isn't in any
					// collection yet it is filed into the one from the folder. A link you
					// already put in a collection yourself is never moved. `excluded` is
					// the row we tried to insert.
					await query.onConflictDoUpdate({
						target: bookmarks.url,
						set: { collectionId: sql`excluded.collection_id` },
						setWhere: isNull(bookmarks.collectionId),
					});
				} else {
					// Skip links already on the board instead of failing the whole batch.
					await query.onConflictDoNothing({ target: bookmarks.url });
				}

				for (const row of chunk) {
					if (!existing.has(row.url)) imported++;
					else if (
						existing.get(row.url) === null &&
						row.collectionId !== null
					) {
						filed++;
					}
				}
			}

			return {
				found: parsed.found,
				imported,
				filed,
				collections: collectionIds.size,
				// Already on the board, plus repeats within the file itself.
				duplicates: rows.length - imported + parsed.duplicates,
				invalid: parsed.invalid,
			};
		}),
	);
