// Bulk import of a browser bookmarks export. The file is parsed in
// `import-parse.server.ts`; this module is the server function that saves the result.
import { createServerFn } from "@tanstack/react-start";
import { inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db/index.server";
import { bookmarks, collections } from "#/db/schema.server";
import { authMiddleware } from "./auth";
import { guard, parseInput, UserError } from "./errors";
import { parseBookmarksHtml } from "./import-parse.server";
import { getOfflineMetadata } from "./metadata.server";

// Every server function here starts with `.middleware([authMiddleware])`: each
// one is a public HTTP endpoint, so each must check the session itself (see
// `auth.ts`). A new function added to this file needs the same line.

// The browser sends the file's text as one JSON string. Each bookmark costs
// ~200 bytes (more with embedded base64 icons), so a 19,000-link Zen export is
// ~6.6 MB. 20 MB leaves room for big libraries while still stopping someone
// from posting something huge to make the server parse it.
const MAX_FILE_CHARS = 20_000_000;

const importSchema = z.object({
	html: z.string().max(MAX_FILE_CHARS, "That file is too large to import"),
	// Put each bookmark in a collection named after its folder in the file.
	useFolders: z.boolean().default(false),
	// Folders the user unticked on the review step: their links are still saved,
	// just without a collection. Only meaningful with `useFolders`.
	excludedFolders: z.array(z.string()).max(50_000).default([]),
});

// The preview only needs the file.
const previewSchema = z.object({
	html: importSchema.shape.html,
});

// Rows per INSERT. Postgres allows ~65k bind parameters per statement and each
// row uses 8, so 500 rows is far inside the limit while still being 1 query
// per 500 links instead of 1 per link.
const CHUNK = 500;

// Which of these URLs are already saved? Chunked because every URL is a bind
// parameter and Postgres caps those at ~65k per statement.
async function findSavedUrls(urls: string[]): Promise<Set<string>> {
	const saved = new Set<string>();
	for (let i = 0; i < urls.length; i += 5000) {
		const rows = await db
			.select({ url: bookmarks.url })
			.from(bookmarks)
			.where(inArray(bookmarks.url, urls.slice(i, i + 5000)));
		for (const row of rows) saved.add(row.url);
	}
	return saved;
}

// CONCEPT: two server functions for one feature. This one is the "dry run" of
// the import: it parses the file and checks the database but writes nothing, so
// the page can show a review step. `importBookmarks` below does the real save.
// (Next.js equivalent: two Server Actions, or two route handlers.)
export const previewImport = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(previewSchema, input))
	.handler(({ data }) =>
		guard(async () => {
			const parsed = parseBookmarksHtml(data.html);
			if (parsed.found === 0) {
				throw new UserError("No bookmarks found in that file");
			}

			const saved = await findSavedUrls(parsed.bookmarks.map((b) => b.url));

			// Tally new vs already-saved links per folder (null = no folder).
			const tally = new Map<
				string | null,
				{ fresh: number; alreadySaved: number }
			>();
			for (const b of parsed.bookmarks) {
				const entry = tally.get(b.folder) ?? { fresh: 0, alreadySaved: 0 };
				if (saved.has(b.url)) entry.alreadySaved++;
				else entry.fresh++;
				tally.set(b.folder, entry);
			}

			const folderNames = [...tally.keys()].filter(
				(name): name is string => name !== null,
			);
			// Folders that already exist as collections get merged into, not duplicated.
			const existing =
				folderNames.length > 0
					? new Set(
							(
								await db
									.select({ name: collections.name })
									.from(collections)
									.where(inArray(collections.name, folderNames))
							).map((c) => c.name),
						)
					: new Set<string>();

			const folders = folderNames
				.map((name) => ({
					name,
					fresh: tally.get(name)?.fresh ?? 0,
					alreadySaved: tally.get(name)?.alreadySaved ?? 0,
					exists: existing.has(name),
				}))
				// Biggest folders first: they are the ones worth a look.
				.sort((a, b) => b.fresh + b.alreadySaved - (a.fresh + a.alreadySaved));

			const alreadySaved = parsed.bookmarks.filter((b) =>
				saved.has(b.url),
			).length;
			return {
				found: parsed.found,
				fresh: parsed.bookmarks.length - alreadySaved,
				// Already on the board, plus repeats within the file itself.
				duplicates: alreadySaved + parsed.duplicates,
				invalid: parsed.invalid,
				folders,
			};
		}),
	);

export const importBookmarks = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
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
				const excluded = new Set(data.excludedFolders);
				const names = [
					...new Set(
						parsed.bookmarks.flatMap((b) =>
							b.folder && !excluded.has(b.folder) ? [b.folder] : [],
						),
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
