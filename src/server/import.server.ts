// The database side of the bookmarks import, scoped to one owner (see the rule
// at the top of `bookmarks.server.ts`). `import.ts` wraps these.
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks, collections } from "#/db/schema.server";
import { UserError } from "./errors";
import { parseBookmarksHtml } from "./import-parse.server";
import { getOfflineMetadata } from "./metadata.server";

// Rows per INSERT. Postgres allows ~65k bind parameters per statement and each
// row uses 9, so 500 rows is far inside the limit while still being 1 query
// per 500 links instead of 1 per link.
const CHUNK = 500;

// Which of these URLs are on this person's board? Let-go ones are not: importing
// them again takes them back, like saving one. Chunked because every URL
// is a bind parameter and Postgres caps those at ~65k per statement.
async function findSavedUrls(
	userId: string,
	urls: string[],
): Promise<Set<string>> {
	const saved = new Set<string>();
	for (let i = 0; i < urls.length; i += 5000) {
		const rows = await db
			.select({ url: bookmarks.url })
			.from(bookmarks)
			.where(
				and(
					eq(bookmarks.userId, userId),
					isNull(bookmarks.archivedAt),
					inArray(bookmarks.url, urls.slice(i, i + 5000)),
				),
			);
		for (const row of rows) saved.add(row.url);
	}
	return saved;
}

// The dry run: parses the file and reads the database but writes nothing, so
// the page can show a review step.
export async function previewBookmarksFile(userId: string, html: string) {
	const parsed = parseBookmarksHtml(html);
	if (parsed.found === 0) {
		throw new UserError("No bookmarks found in that file");
	}

	const saved = await findSavedUrls(
		userId,
		parsed.bookmarks.map((b) => b.url),
	);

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
							.where(
								and(
									eq(collections.userId, userId),
									inArray(collections.name, folderNames),
								),
							)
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

	const alreadySaved = parsed.bookmarks.filter((b) => saved.has(b.url)).length;
	return {
		found: parsed.found,
		fresh: parsed.bookmarks.length - alreadySaved,
		// Already on the board, plus repeats within the file itself.
		duplicates: alreadySaved + parsed.duplicates,
		invalid: parsed.invalid,
		folders,
	};
}

export async function importBookmarksFile(
	userId: string,
	data: { html: string; useFolders: boolean; excludedFolders: string[] },
) {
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
				.values(names.map((name) => ({ userId, name })))
				.onConflictDoNothing({
					target: [collections.userId, collections.name],
				});
			const found = await db
				.select({ id: collections.id, name: collections.name })
				.from(collections)
				.where(
					and(eq(collections.userId, userId), inArray(collections.name, names)),
				);
			for (const c of found) collectionIds.set(c.name, c.id);
		}
	}

	const rows = parsed.bookmarks.map((b) => ({
		userId,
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
						archivedAt: bookmarks.archivedAt,
					})
					.from(bookmarks)
					.where(
						and(
							eq(bookmarks.userId, userId),
							inArray(
								bookmarks.url,
								chunk.map((r) => r.url),
							),
						),
					)
			).map((r) => [r.url, r]),
		);

		// A link you saved earlier keeps its data. It comes back if you had let it
		// go, and is filed into the folder's collection only if it has none: one
		// you put somewhere yourself is never moved. `excluded` is the row we
		// tried to insert.
		await db
			.insert(bookmarks)
			.values(chunk)
			.onConflictDoUpdate({
				target: [bookmarks.userId, bookmarks.url],
				set: {
					archivedAt: null,
					collectionId: sql`coalesce(${bookmarks.collectionId}, excluded.collection_id)`,
				},
			});

		for (const row of chunk) {
			const before = existing.get(row.url);
			if (!before || before.archivedAt) imported++;
			else if (before.collectionId === null && row.collectionId !== null) {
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
}
