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
import { saveBookmark } from "./bookmarks.server";
import { guard, parseInput } from "./errors";
import { normalizeUrl, withProtocol } from "./url";

// Every server function here starts with `.middleware([authMiddleware])`: each
// one is a public HTTP endpoint, so each must check the session itself (see
// `auth.ts`). A new function added to this file needs the same line.

// Bookmarks per page. 24 divides evenly into the 2- and 3-column grids, so the
// last row of a full page is never ragged.
const PAGE_SIZE = 24;

// `kind` filters in SQL (not in the browser) because the browser only ever
// holds one page. `cursor` is the id of the last bookmark already shown.
const listSchema = z.object({
	kind: z.enum(["video", "link"]).optional(),
	// Only the bookmarks of one collection (the collection detail page).
	collectionId: z.number().int().positive().optional(),
	cursor: z.number().int().positive().optional(),
	// Search text: matches a bookmark's title or its domain. Trimmed, and capped
	// so nobody can send a megabyte of pattern.
	q: z.string().trim().max(100).optional(),
	// One tag from the board's tag filter. Stored tags are lowercase, so the
	// handler lowercases the input before matching.
	tag: z.string().trim().max(30).optional(),
});

// LIKE treats `%` and `_` as wildcards and `\` as the escape character. Search
// text comes from a person typing, so those three are escaped: searching for
// "50%" must find "50%", not everything that starts with "50".
function escapeLike(text: string): string {
	return text.replace(/[\\%_]/g, "\\$&");
}

// Case-insensitive "contains" on the title or the domain. The domain is the
// part of the URL between the 2nd and 3rd slash (`https://www.example.com/a/b`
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
			// Rows with no `kind` (saved before the column existed) count as links,
			// and `ne` alone would drop them because `NULL <> 'youtube'` is unknown.
			const kindFilter =
				data.kind === "video"
					? eq(bookmarks.kind, "youtube")
					: data.kind === "link"
						? or(isNull(bookmarks.kind), ne(bookmarks.kind, "youtube"))
						: undefined;

			const collectionFilter =
				data.collectionId === undefined
					? undefined
					: eq(bookmarks.collectionId, data.collectionId);

			// `tags` is a text[] column, so "has this tag" is an array containment
			// check (`tags @> ARRAY['tag']`) rather than a join. Postgres uses the
			// GIN index if one is added later; a personal library scans fast.
			const tag = data.tag?.toLowerCase();
			const tagFilter = tag ? arrayContains(bookmarks.tags, [tag]) : undefined;

			// Search filter is undefined when there is no query, which `and()`
			// ignores, so no special case is needed below.
			const searchFilter = buildSearchFilter(data.q);

			// `and()` ignores undefined parts, so no filter / no cursor just works.
			const [rows, [{ total }]] = await Promise.all([
				db
					.select()
					.from(bookmarks)
					.where(
						and(
							kindFilter,
							collectionFilter,
							searchFilter,
							tagFilter,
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
					.where(and(kindFilter, collectionFilter, searchFilter, tagFilter)),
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

// Quick search for the command palette: the same title-or-domain matching as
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
				.where(buildSearchFilter(data.q))
				.orderBy(desc(bookmarks.id))
				.limit(8);
			return { items };
		}),
	);

// Tags with how many bookmarks carry each one, for the board's tag filter.
// Counted in SQL (unnest turns the text[] into rows) because the browser only
// needs the list, not every bookmark. Most-used tags come first so the popover
// is useful before you type anything.
export const getTags = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(() =>
		guard(async () => {
			const result = await db.execute(sql`
				select tag, count(*)::int as count
				from ${bookmarks}, unnest(${bookmarks.tags}) as tag
				where tag <> ''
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
	.handler(() =>
		guard(async () => {
			// One grouped count instead of three full scans: null kinds count as
			// links, matching the `kind=link` filter in getBookmarks.
			const rows = await db
				.select({
					kind: bookmarks.kind,
					count: sql<number>`count(*)::int`,
				})
				.from(bookmarks)
				.groupBy(bookmarks.kind);
			let videos = 0;
			let links = 0;
			for (const row of rows) {
				if (row.kind === "youtube") videos += Number(row.count);
				else links += Number(row.count);
			}
			return { total: videos + links, videos, links };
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
			await db.delete(bookmarks).where(eq(bookmarks.id, data.id));
			return { id: data.id };
		}),
	);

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
