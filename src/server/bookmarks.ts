// Phase 1: server-side bookmark operations.
//
// CONCEPT: server functions. `createServerFn` is TanStack Start's answer to
// Next.js Server Actions + route handlers. The `handler` body only ever runs
// on the server (so it can use `db` and secrets), but you call the function
// from loaders and components like a normal async function. On the client the
// bundler replaces it with a fetch to an auto-generated endpoint.
import { createServerFn } from "@tanstack/react-start";
import { desc } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import { bookmarks } from "#/db/schema";

// GET function: used by the route loader to read data.
// No input, so no validator is needed.
export const getBookmarks = createServerFn({ method: "GET" }).handler(
	async () => {
		// Newest first, as the plan asks.
		return db.select().from(bookmarks).orderBy(desc(bookmarks.createdAt));
	},
);

// Input schema, defined once so the validator and its error messages live
// together. Why not `z.string().url()`? It accepts schemes like `javascript:`,
// and a saved `javascript:` link rendered in an <a> tag is an XSS hole. So we
// parse with `new URL()` ourselves and allow only http(s).
const addBookmarkSchema = z.object({
	url: z
		.string()
		.trim()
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
		),
});

// POST function: it mutates data, so it uses POST (GET must stay side-effect
// free, since browsers and prefetchers may repeat it).
//
// CONCEPT: `.validator()` runs before the handler and gives `data` its type.
// Never trust client input: the browser can call this endpoint with anything,
// so validation must live on the server, not only in the form.
// (Newer Start versions rename it `inputValidator`; this version uses `validator`.)
export const addBookmark = createServerFn({ method: "POST" })
	.validator((input: unknown) => addBookmarkSchema.parse(input))
	.handler(async ({ data }) => {
		const [created] = await db
			.insert(bookmarks)
			.values({ url: data.url })
			.returning();
		return created;
	});
