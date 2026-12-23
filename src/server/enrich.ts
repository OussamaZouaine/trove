// Server functions for smart summaries and tags, called from Settings (stats)
// and the bookmark cards/list rows (one bookmark at a time).
// The actual work (Gemini call, page fetch, database queries) lives in
// `enrich.server.ts`; this file only adds auth, input validation and safe
// error handling, like every other `src/server/*.ts` module.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "./auth";
import { enrichForUser, enrichStats } from "./enrich.server";
import { guard, parseInput } from "./errors";

export const getEnrichStats = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(({ context }) => guard(() => enrichStats(context.user.id)));

const enrichOneSchema = z.object({
	id: z.number().int().positive("Invalid bookmark id"),
});

// POST: summarize and tag ONE bookmark, for the sparkles button on a card or a
// list row.
export const enrichBookmark = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(enrichOneSchema, input))
	.handler(({ data, context }) =>
		guard(() => enrichForUser(context.user.id, data.id)),
	);
