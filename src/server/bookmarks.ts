// Server-side bookmark operations.
//
// CONCEPT: server functions. `createServerFn` is TanStack Start's answer to
// Next.js Server Actions + route handlers. The `handler` body only ever runs
// on the server (so it can use `db` and secrets), but you call the function
// from loaders and components like a normal async function. On the client the
// bundler replaces it with a fetch to an auto-generated endpoint.
import { createServerFn } from "@tanstack/react-start";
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
import { z } from "zod";
import { db } from "#/db/index.server";
import { bookmarks } from "#/db/schema.server";
import { CONFIRM_WORD } from "#/lib/confirm-delete";
import { authMiddleware } from "./auth";
import {
	removeBookmark,
	saveBookmark,
	undoRemoveBookmark,
} from "./bookmarks.server";
import { guard, parseInput } from "./errors";
import { normalizeUrl, withProtocol } from "./url";

// Every server function here starts with `.middleware([authMiddleware])`: each
// one is a public HTTP endpoint, so each must check the session itself (see
// `auth.ts`). A new function added to this file needs the same line.

// Bookmarks per page. 24 divides evenly into the 2- and 3-column grids, so the
// last row of a full page is never ragged.
const PAGE_SIZE = 24;

// What the board can filter by. Shared by the rows and by the counts on the
// type pills and tag chips, so the numbers always agree with the results.
const filterSchema = z.object({
	kind: z.enum(["video", "link"]).optional(),
	// Search text: title, domain, summary or tag. Trimmed, and capped so nobody
	// can send a megabyte of pattern.
	q: z.string().trim().max(100).optional(),
	// A bookmark must carry ALL of these. Stored tags are lowercase.
	tags: z.array(z.string().trim().toLowerCase().max(30)).max(10).optional(),
});

// `kind` filters in SQL (not in the browser) because the browser only ever
// holds one page. `cursor` is the id of the last bookmark already shown.
const listSchema = filterSchema.extend({
	// Only the bookmarks of one collection (the collection detail page).
	collectionId: z.number().int().positive().optional(),
	cursor: z.number().int().positive().optional(),
});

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

// The WHERE conditions for one set of filters. Unset ones are `undefined`,
// which `and()` ignores.
function buildFilters({ kind, q, tags }: z.infer<typeof filterSchema>) {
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
		isNull(bookmarks.archivedAt),
		kindFilter,
		buildSearchFilter(q),
		tagFilter,
	);
}

// GET function: used by the route loader (first page) and by "Load more".
//
// CONCEPT: keyset (cursor) pagination. Instead of `OFFSET 48` (which skips and
// repeats rows when something is added or deleted between two requests, and
// gets slower the deeper you go), we ask for "the next rows older than the last
// one I saw". With `serial` ids, "newest first" is the same order as "highest
// id first", so the id is a cursor that is exact (no timestamp rounding, no
// ties: an import inserts thousands of rows with the same `createdAt`).
//
// Every handler body is wrapped in `guard` (see errors.ts) so that an unexpected
// failure, such as the database being down, never leaks its raw message.
export const getBookmarks = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(listSchema, input ?? {}))
	.handler(({ data }) =>
		guard(async () => {
			const filters = and(
				buildFilters(data),
				data.collectionId === undefined
					? undefined
					: eq(bookmarks.collectionId, data.collectionId),
			);

			// `and()` ignores undefined parts, so no filter / no cursor just works.
			const [rows, [{ total }]] = await Promise.all([
				db
					.select()
					.from(bookmarks)
					.where(
						and(
							filters,
							data.cursor ? lt(bookmarks.id, data.cursor) : undefined,
						),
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
		}),
	);

// Quick search for the command palette: the same matching as
// `getBookmarks`, but only the handful of fields a result row draws and just
// the newest few matches. Kept separate from `getBookmarks` (which loads full
// bookmark rows, summary and tags included) so typing in the palette doesn't
// ship a whole page of cards' worth of data; the server does the matching
// rather than filtering one loaded page, so results cover the WHOLE library,
// not just the 24 rows the board happens to be showing.
//
// With no query it returns the newest bookmarks, so the palette still has
// content the moment it opens.
export const searchBookmarks = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((input: unknown) =>
		parseInput(
			z.object({ q: z.string().trim().max(100).optional() }),
			input ?? {},
		),
	)
	.handler(({ data }) =>
		guard(async () => {
			const items = await db
				.select({
					id: bookmarks.id,
					title: bookmarks.title,
					url: bookmarks.url,
					kind: bookmarks.kind,
					collectionId: bookmarks.collectionId,
				})
				.from(bookmarks)
				.where(and(isNull(bookmarks.archivedAt), buildSearchFilter(data.q)))
				.orderBy(desc(bookmarks.id))
				.limit(8);
			return { items };
		}),
	);

// Tags of the bookmarks that match the current filters, with how many carry
// each one: a count is what you'd get by adding that tag. Counted in SQL
// (unnest turns the text[] into rows), most used first.
export const getTags = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(filterSchema, input ?? {}))
	.handler(({ data }) =>
		guard(async () => {
			const result = await db.execute(sql`
				select tag, count(*)::int as count
				from ${bookmarks}, unnest(${bookmarks.tags}) as tag
				where ${and(sql`tag <> ''`, buildFilters(data))}
				group by tag
				order by count desc, tag asc
			`);
			return (result.rows as { tag: string; count: number }[]).map((row) => ({
				tag: row.tag,
				count: Number(row.count),
			}));
		}),
	);

export const getBookmarkStats = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	// No `kind`: each type pill shows what choosing it would give.
	.validator((input: unknown) =>
		parseInput(filterSchema.omit({ kind: true }), input ?? {}),
	)
	.handler(({ data }) =>
		guard(async () => {
			// One grouped count instead of three full scans: null kinds count as
			// links, matching the `kind=link` filter in getBookmarks.
			const [rows, [{ library }]] = await Promise.all([
				db
					.select({
						kind: bookmarks.kind,
						count: sql<number>`count(*)::int`,
					})
					.from(bookmarks)
					.where(buildFilters(data))
					.groupBy(bookmarks.kind),
				db
					.select({ library: sql<number>`count(*)::int` })
					.from(bookmarks)
					.where(isNull(bookmarks.archivedAt)),
			]);
			let videos = 0;
			let links = 0;
			for (const row of rows) {
				if (row.kind === "youtube") videos += Number(row.count);
				else links += Number(row.count);
			}
			return { total: videos + links, videos, links, library };
		}),
	);

// Input schema, defined once so the validator and its error messages live
// together. Why not `z.string().url()`? It accepts schemes like `javascript:`,
// and a saved `javascript:` link rendered in an <a> tag is an XSS hole. So we
// parse with `new URL()` ourselves and allow only http(s).
//
// Exported because the extension's API route (`routes/api/extension/save.ts`)
// validates the same way; the two entry points must never drift apart.
export const addBookmarkSchema = z.object({
	url: z
		.string()
		.trim()
		// "github.com/foo" -> "https://github.com/foo" (see url.ts).
		.transform(withProtocol)
		.refine(
			(value) => {
				try {
					const { protocol } = new URL(value);
					return protocol === "http:" || protocol === "https:";
				} catch {
					// `new URL` throws on anything that isn't an absolute URL.
					return false;
				}
			},
			{ message: "Enter a valid http(s) URL" },
		)
		// Runs only after the refine above passed, so `normalizeUrl` can assume
		// a valid http(s) URL. The result is what gets saved (and compared for
		// duplicates), so tracking params never reach the database.
		.transform(normalizeUrl),
	// Save straight into this collection (the "New bookmark" button on a
	// collection page). Left out = not in any collection.
	collectionId: z.number().int().positive().optional(),
});

// The insert itself lives in `bookmarks.server.ts` (shared with the browser
// extension's API route). It is server-only, so it is kept out of this module's
// browser build by TanStack Start's import protection.

// POST function: it mutates data, so it uses POST (GET must stay side-effect
// free, since browsers and prefetchers may repeat it).
//
// CONCEPT: `.validator()` runs before the handler and gives `data` its type.
// Never trust client input: the browser can call this endpoint with anything,
// so validation must live on the server, not only in the form.
// (Newer Start versions rename it `inputValidator`; this version uses `validator`.)
export const addBookmark = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(addBookmarkSchema, input))
	.handler(({ data }) =>
		guard(() => saveBookmark(data.url, data.collectionId)),
	);

// POST function again: deleting changes data. The id comes from the client, so
// it is validated like any other input (a positive integer, nothing else).
const deleteBookmarkSchema = z.object({
	id: z.number().int().positive("Invalid bookmark id"),
});

export const deleteBookmark = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(deleteBookmarkSchema, input))
	.handler(({ data }) =>
		guard(async () => {
			// Deleting an id that no longer exists (say, from a second open tab)
			// simply matches zero rows, so the call is safe to repeat.
			await removeBookmark(data.id);
			return { id: data.id };
		}),
	);

export const undoDeleteBookmark = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(deleteBookmarkSchema, input))
	.handler(({ data }) => guard(() => undoRemoveBookmark(data.id)));

// Wipe every bookmark. Collections stay (now empty); only the links go.
//
// The Settings dialog makes you type the word DELETE. The SAME word is required
// here, on the server, because a button that is disabled in the browser is only
// a suggestion: a replayed request, a bug, or a second tab must not be able to
// empty the board with an empty body.
const deleteAllSchema = z.object({
	confirm: z.literal(CONFIRM_WORD, {
		error: `Type ${CONFIRM_WORD} to confirm`,
	}),
});

export const deleteAllBookmarks = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(deleteAllSchema, input))
	.handler(() =>
		guard(async () => {
			// node-postgres reports how many rows the DELETE removed.
			const result = await db.delete(bookmarks);
			return { deleted: result.rowCount ?? 0 };
		}),
	);
