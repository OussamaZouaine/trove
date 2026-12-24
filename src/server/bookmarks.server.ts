// Every bookmark query, each scoped to one owner. The server functions in
// `bookmarks.ts` and the extension's API route are thin wrappers that pass the
// signed-in user's id; keeping the SQL here also lets the isolation test call it.
//
// The rule for this and every other `*.server.ts` query file: take `userId`
// first, filter on it in every statement, and treat another user's row like a
// missing one. `userId` comes from the session or token, never from input.
//
// Server-only (drizzle, cheerio), so it lives in a `.server.ts` module: the
// import-protection plugin keeps this file out of the browser bundle even though
// `bookmarks.ts` (which exports the server functions) is imported by the client.
import {
	and,
	arrayContains,
	desc,
	eq,
	ilike,
	isNull,
	lt,
	ne,
	or,
	sql,
} from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks, collections } from "#/db/schema.server";
import { UserError } from "./errors";
import { getMetadata } from "./metadata.server";
import { takeSlot } from "./rate-limit.server";
import { assertPublicUrl } from "./ssrf.server";

// Bookmarks per page. 24 divides evenly into the 2- and 3-column grids, so the
// last row of a full page is never ragged.
const PAGE_SIZE = 24;

// What the board can filter by. Shared by the rows and by the counts on the
// type pills and tag chips, so the numbers always agree with the results.
export type BookmarkFilters = {
	kind?: "video" | "link";
	q?: string;
	tags?: string[];
	collectionId?: number;
};

// LIKE treats `%` and `_` as wildcards and `\` as the escape character. Search
// text comes from a person typing, so those three are escaped: searching for
// "50%" must find "50%", not everything that starts with "50".
function escapeLike(text: string): string {
	return text.replace(/[\\%_]/g, "\\$&");
}

// Case-insensitive "contains" on the title, domain, summary or any tag. The
// domain is the part of the URL between the 2nd and 3rd slash (`https://www.example.com/a/b`
// -> `www.example.com`), so searching "example" matches the site but not a
// bookmark whose PATH happens to contain it. `ILIKE` is Postgres's
// case-insensitive LIKE. A few thousand rows are scanned in a millisecond; a
// trigram index would only matter at hundreds of thousands.
//
// Shared by the board's filter and the command palette's quick search so the
// two can never disagree about what "matches".
function buildSearchFilter(q: string | undefined) {
	if (!q) return undefined;
	const pattern = `%${escapeLike(q)}%`;
	return or(
		ilike(bookmarks.title, pattern),
		sql`split_part(${bookmarks.url}, '/', 3) ilike ${pattern}`,
		ilike(bookmarks.summary, pattern),
		sql`exists (select 1 from unnest(${bookmarks.tags}) as t where t ilike ${pattern})`,
	);
}

// The WHERE conditions for one owner and one set of filters. Unset ones are
// `undefined`, which `and()` ignores.
function buildFilters(
	userId: string,
	{ kind, q, tags, collectionId }: BookmarkFilters,
) {
	// Rows with no `kind` (saved before the column existed) count as links,
	// and `ne` alone would drop them because `NULL <> 'youtube'` is unknown.
	const kindFilter =
		kind === "video"
			? eq(bookmarks.kind, "youtube")
			: kind === "link"
				? or(isNull(bookmarks.kind), ne(bookmarks.kind, "youtube"))
				: undefined;
	// `tags` is a text[] column, so "has all of these" is array containment
	// (`tags @> ARRAY[...]`) rather than a join.
	const tagFilter = tags?.length
		? arrayContains(bookmarks.tags, tags)
		: undefined;
	// Let-go bookmarks never show on the board or in its counts.
	return and(
		eq(bookmarks.userId, userId),
		isNull(bookmarks.archivedAt),
		collectionId === undefined
			? undefined
			: eq(bookmarks.collectionId, collectionId),
		kindFilter,
		buildSearchFilter(q),
		tagFilter,
	);
}

// One page of the board, newest first.
//
// CONCEPT: keyset (cursor) pagination. Instead of `OFFSET 48` (which skips and
// repeats rows when something is added or deleted between two requests, and
// gets slower the deeper you go), we ask for "the next rows older than the last
// one I saw". With `serial` ids, "newest first" is the same order as "highest
// id first", so the id is a cursor that is exact (no timestamp rounding, no
// ties: an import inserts thousands of rows with the same `createdAt`).
export async function listBookmarks(
	userId: string,
	data: BookmarkFilters & { cursor?: number },
) {
	const filters = buildFilters(userId, data);

	// `and()` ignores undefined parts, so no filter / no cursor just works.
	const [rows, [{ total }]] = await Promise.all([
		db
			.select()
			.from(bookmarks)
			.where(
				and(filters, data.cursor ? lt(bookmarks.id, data.cursor) : undefined),
			)
			.orderBy(desc(bookmarks.id))
			// One extra row tells us whether another page exists, without a
			// second query.
			.limit(PAGE_SIZE + 1),
		// Total for the current filter, for the "N bookmarks" header.
		db
			.select({ total: sql<number>`count(*)::int` })
			.from(bookmarks)
			.where(filters),
	]);

	const hasMore = rows.length > PAGE_SIZE;
	const items = hasMore ? rows.slice(0, PAGE_SIZE) : rows;
	return {
		items,
		total,
		nextCursor: hasMore ? items[items.length - 1].id : null,
	};
}

// The newest few matches for the command palette, with only the fields a result
// row draws.
export function quickSearch(userId: string, q: string | undefined) {
	// Whole rows: the palette's preview draws the same fields as the board's.
	return db
		.select()
		.from(bookmarks)
		.where(buildFilters(userId, { q }))
		.orderBy(desc(bookmarks.id))
		.limit(8);
}

// Tags in the current type, search and collection, each with what you'd get by
// adding it to the selected ones (0 is kept). The order ignores the selected
// tags on purpose, so picking one never moves the chips under the cursor.
// Counted in SQL (unnest turns the text[] into rows), most used first.
export async function listTags(userId: string, filters: BookmarkFilters) {
	const matches = filters.tags?.length
		? arrayContains(bookmarks.tags, filters.tags)
		: sql`true`;
	const result = await db.execute(sql`
		select tag, (count(*) filter (where ${matches}))::int as count
		from ${bookmarks}, unnest(${bookmarks.tags}) as tag
		where ${and(sql`tag <> ''`, buildFilters(userId, { ...filters, tags: undefined }))}
		group by tag
		order by count(*) desc, tag asc
	`);
	return (result.rows as { tag: string; count: number }[]).map((row) => ({
		tag: row.tag,
		count: Number(row.count),
	}));
}

// The numbers on the All / Videos / Links pills, plus the size of the whole
// library (or of the collection being filtered).
export async function bookmarkStats(userId: string, filters: BookmarkFilters) {
	// One grouped count instead of three full scans: null kinds count as
	// links, matching the `kind=link` filter above.
	const [rows, [{ library }]] = await Promise.all([
		db
			.select({
				kind: bookmarks.kind,
				count: sql<number>`count(*)::int`,
			})
			.from(bookmarks)
			.where(buildFilters(userId, filters))
			.groupBy(bookmarks.kind),
		db
			.select({ library: sql<number>`count(*)::int` })
			.from(bookmarks)
			.where(buildFilters(userId, { collectionId: filters.collectionId })),
	]);
	let videos = 0;
	let links = 0;
	for (const row of rows) {
		if (row.kind === "youtube") videos += Number(row.count);
		else links += Number(row.count);
	}
	return { total: videos + links, videos, links, library };
}

// Deleted rows kept for the "Undo" toast. Held here so the browser only sends
// back an id, never row contents (a forged embedUrl would end up in an iframe).
// In memory, so a redeploy within the window loses the undo; more than one app
// instance would need a column instead.
const UNDO_WINDOW_MS = 5 * 60_000;
const recentlyDeleted = new Map<
	number,
	{ row: typeof bookmarks.$inferSelect; expiry: NodeJS.Timeout }
>();

export async function removeBookmark(userId: string, id: number) {
	const [row] = await db
		.delete(bookmarks)
		.where(and(eq(bookmarks.id, id), eq(bookmarks.userId, userId)))
		.returning();
	if (!row) return;
	const expiry = setTimeout(() => recentlyDeleted.delete(id), UNDO_WINDOW_MS);
	expiry.unref();
	recentlyDeleted.set(id, { row, expiry });
}

export async function undoRemoveBookmark(userId: string, id: number) {
	const { row, expiry } = recentlyDeleted.get(id) ?? {};
	// The map is shared by everyone, so the owner check is what stops one person
	// from restoring (and probing) another's deletes.
	if (row?.userId !== userId) {
		throw new UserError("It's too late to undo that delete");
	}

	// Its collection may have been deleted in the meantime.
	const [collection] = row.collectionId
		? await db
				.select({ id: collections.id })
				.from(collections)
				.where(
					and(
						eq(collections.id, row.collectionId),
						eq(collections.userId, userId),
					),
				)
		: [];
	const [restored] = await db
		.insert(bookmarks)
		.values({ ...row, collectionId: collection?.id ?? null })
		.onConflictDoNothing()
		.returning({ id: bookmarks.id });
	// Or it would still fire and cut short the undo of a later delete.
	clearTimeout(expiry);
	recentlyDeleted.delete(id);
	if (!restored) throw new UserError("You already saved this link again");
}

// Wipes one person's bookmarks, let-go ones included. Returns how many.
export async function removeAllBookmarks(userId: string) {
	// node-postgres reports how many rows the DELETE removed.
	const result = await db.delete(bookmarks).where(eq(bookmarks.userId, userId));
	return result.rowCount ?? 0;
}

// The insert itself, shared by `addBookmark` (session cookie) and the browser
// extension's API route (personal access token). Keeping it in one place means
// duplicates, SSRF checks, URL cleaning and metadata behave identically no
// matter how a link arrives.
export async function saveBookmark(
	userId: string,
	url: string,
	collectionId?: number,
	// Off for the extension: its right-click save picks the last-used collection
	// by itself, so it must not refile a link you already have.
	// `stash`: one tab of a whole window, counted against its own, larger limit.
	{ moveExisting = false, stash = false } = {},
): Promise<typeof bookmarks.$inferSelect & { moved?: boolean }> {
	takeSlot(stash ? "stash" : "save", userId);
	// Refuse localhost and private-network addresses up front (SSRF, see
	// ssrf.server.ts). The error message is safe to show: it names no internals.
	await assertPublicUrl(new URL(url));

	// A collection that was deleted in another tab would otherwise fail on the
	// foreign key; check first so the message is readable. The owner filter is
	// the only thing that stops a link landing in someone else's collection.
	if (collectionId !== undefined) {
		const [found] = await db
			.select({ id: collections.id })
			.from(collections)
			.where(
				and(eq(collections.id, collectionId), eq(collections.userId, userId)),
			);
		if (!found) throw new UserError("That collection no longer exists");
	}

	// Check for a duplicate BEFORE fetching metadata: the fetch can take up
	// to ~8s, and there is no point downloading a page we already have.
	const [duplicate] = await db
		.select({
			id: bookmarks.id,
			archivedAt: bookmarks.archivedAt,
			collectionId: bookmarks.collectionId,
		})
		.from(bookmarks)
		.where(and(eq(bookmarks.userId, userId), eq(bookmarks.url, url)))
		.limit(1);
	if (duplicate?.archivedAt) {
		// Saving a let-go link again is how you take it back.
		const [restored] = await db
			.update(bookmarks)
			.set({ archivedAt: null, ...(collectionId && { collectionId }) })
			.where(and(eq(bookmarks.id, duplicate.id), eq(bookmarks.userId, userId)))
			.returning();
		return restored;
	}
	if (duplicate) {
		if (!moveExisting || collectionId === undefined) {
			throw new UserError("You already saved this link");
		}
		if (duplicate.collectionId === collectionId) {
			throw new UserError("This link is already in this collection");
		}
		const [moved] = await db
			.update(bookmarks)
			.set({ collectionId })
			.where(and(eq(bookmarks.id, duplicate.id), eq(bookmarks.userId, userId)))
			.returning();
		return { ...moved, moved: true };
	}

	// Fetch the preview data BEFORE inserting so the row is written once,
	// already complete. `getMetadata` never throws, so a broken site can't
	// block saving. The cost: "Add" waits for that fetch (at most ~8s).
	const metadata = await getMetadata(url);

	// The check above can lose a race (two tabs adding the same link at the
	// same moment). `onConflictDoNothing` turns the database's unique
	// constraint into an empty result instead of a crash, so we can still
	// answer with the same friendly message.
	const [created] = await db
		.insert(bookmarks)
		.values({
			userId,
			url,
			...metadata,
			collectionId: collectionId ?? null,
		})
		.onConflictDoNothing({ target: [bookmarks.userId, bookmarks.url] })
		.returning();
	if (!created) {
		throw new UserError("You already saved this link");
	}
	return created;
}
