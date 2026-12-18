// Server functions for smart summaries and tags, called from Settings.
// The actual work (Gemini call, page fetch, database updates) lives in
// `enrich.server.ts`; this file only adds auth, input validation and safe
// error handling, like every other `src/server/*.ts` module.
import { createServerFn } from "@tanstack/react-start";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db/index.server";
import { bookmarks } from "#/db/schema.server";
import { authMiddleware } from "./auth";
import { enrichBatch, isGeminiConfigured } from "./enrich.server";
import { guard, parseInput, UserError } from "./errors";

// Counts for Settings. Selects only the status column, so the page loader
// never ships 4,000 bookmark rows just to show "N pending".
export const getEnrichStats = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(() =>
		guard(async () => {
			const rows = await db
				.select({
					status: bookmarks.enrichStatus,
					count: sql<number>`count(*)::int`,
				})
				.from(bookmarks)
				.groupBy(bookmarks.enrichStatus);

			const counts = { pending: 0, done: 0, failed: 0 };
			for (const row of rows) {
				if (row.status === "pending") counts.pending = row.count;
				else if (row.status === "done") counts.done = row.count;
				else if (row.status === "failed") counts.failed = row.count;
			}
			return { ...counts, configured: isGeminiConfigured() };
		}),
	);

const enrichSchema = z.object({
	// A batch is synchronous within one HTTP request, so keep it small; the
	// bulk backfill uses `scripts/enrich.ts` instead of the UI.
	limit: z.number().int().min(1).max(10).optional(),
	retryFailed: z.boolean().optional(),
});

// POST: enriches up to `limit` bookmarks (default 5) with Gemini. Returns how
// many succeeded, failed or hit the free-tier rate limit so Settings can say
// what happened without pretending a partial batch was complete.
export const enrichPending = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(enrichSchema, input ?? {}))
	.handler(({ data }) =>
		guard(async () => {
			const result = await enrichBatch({
				limit: data.limit ?? 5,
				retryFailed: data.retryFailed ?? false,
			});
			if (result.missingKey) {
				throw new UserError(
					"Add GEMINI_API_KEY to the server's environment to turn on smart summaries",
				);
			}
			return result;
		}),
	);
