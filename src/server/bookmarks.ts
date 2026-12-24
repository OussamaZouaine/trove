// Server-side bookmark operations. The queries are in `bookmarks.server.ts`;
// this file adds auth, input validation and safe error handling.
//
// CONCEPT: server functions. `createServerFn` is TanStack Start's answer to
// Next.js Server Actions + route handlers. The `handler` body only ever runs
// on the server (so it can use `db` and secrets), but you call the function
// from loaders and components like a normal async function. On the client the
// bundler replaces it with a fetch to an auto-generated endpoint.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CONFIRM_WORD } from "#/lib/confirm-delete";
import { authMiddleware } from "./auth";
import {
	bookmarkStats,
	listBookmarks,
	listTags,
	quickSearch,
	removeAllBookmarks,
	removeBookmark,
	saveBookmark,
	undoRemoveBookmark,
} from "./bookmarks.server";
import { guard, parseInput } from "./errors";
import { MAX_URL, normalizeUrl, withProtocol } from "./url";

// Every server function here starts with `.middleware([authMiddleware])`: each
// one is a public HTTP endpoint, so each must check the session itself (see
// `auth.ts`). A new function added to this file needs the same line.
//
// `context.user` is what that middleware added: whose library to work on. It
// comes from the session cookie, never from the request's input.

// What the board can filter by (`BookmarkFilters` in `bookmarks.server.ts`).
const filterSchema = z.object({
	kind: z.enum(["video", "link"]).optional(),
	// Search text: title, domain, summary or tag. Trimmed, and capped so nobody
	// can send a megabyte of pattern.
	q: z.string().trim().max(100).optional(),
	// A bookmark must carry ALL of these. Stored tags are lowercase.
	tags: z.array(z.string().trim().toLowerCase().max(30)).max(10).optional(),
	// Only the bookmarks of one collection (its page).
	collectionId: z.number().int().positive().optional(),
});

// `kind` filters in SQL (not in the browser) because the browser only ever
// holds one page. `cursor` is the id of the last bookmark already shown.
const listSchema = filterSchema.extend({
	cursor: z.number().int().positive().optional(),
});

// GET function: used by the route loader (first page) and by "Load more".
//
// Every handler body is wrapped in `guard` (see errors.ts) so that an unexpected
// failure, such as the database being down, never leaks its raw message.
export const getBookmarks = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(listSchema, input ?? {}))
	.handler(({ data, context }) =>
		guard(() => listBookmarks(context.user.id, data)),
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
	.handler(({ data, context }) =>
		guard(async () => ({
			items: await quickSearch(context.user.id, data.q),
		})),
	);

export const getTags = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(filterSchema, input ?? {}))
	.handler(({ data, context }) => guard(() => listTags(context.user.id, data)));

export const getBookmarkStats = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	// No `kind`: each type pill shows what choosing it would give.
	.validator((input: unknown) =>
		parseInput(filterSchema.omit({ kind: true }), input ?? {}),
	)
	.handler(({ data, context }) =>
		guard(() => bookmarkStats(context.user.id, data)),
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
		// Refused before any parsing. Looser than MAX_URL, because tracking params
		// that are about to be stripped count here.
		.max(MAX_URL * 4, "That link is too long")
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
		.transform(normalizeUrl)
		.refine((url) => url.length <= MAX_URL, "That link is too long"),
	// Save straight into this collection (the "New bookmark" button on a
	// collection page). Left out = not in any collection.
	collectionId: z.number().int().positive().optional(),
});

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
	.handler(({ data, context }) =>
		guard(() =>
			saveBookmark(context.user.id, data.url, data.collectionId, {
				moveExisting: true,
			}),
		),
	);

// POST function again: deleting changes data. The id comes from the client, so
// it is validated like any other input (a positive integer, nothing else).
const deleteBookmarkSchema = z.object({
	id: z.number().int().positive("Invalid bookmark id"),
});

export const deleteBookmark = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(deleteBookmarkSchema, input))
	.handler(({ data, context }) =>
		guard(async () => {
			// Deleting an id that no longer exists (say, from a second open tab)
			// simply matches zero rows, so the call is safe to repeat.
			await removeBookmark(context.user.id, data.id);
			return { id: data.id };
		}),
	);

export const undoDeleteBookmark = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(deleteBookmarkSchema, input))
	.handler(({ data, context }) =>
		guard(() => undoRemoveBookmark(context.user.id, data.id)),
	);

// Wipe every bookmark of the signed-in user. Collections stay (now empty); only
// the links go.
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
	.handler(({ context }) =>
		guard(async () => ({
			deleted: await removeAllBookmarks(context.user.id),
		})),
	);
