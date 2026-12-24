// Server functions for the Daily Edition and what it follows. The queries are
// in `edition.server.ts` and `feeds.server.ts`. Same rules as bookmarks.ts:
// `authMiddleware` on each, input validated here, handlers inside `guard`.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { BUDGETS } from "#/lib/edition";
import { authMiddleware } from "./auth";
import { getEdition, saveFeedItem, setEntryDone } from "./edition.server";
import { guard, parseInput } from "./errors";
import { addFollow, removeFollow } from "./feeds.server";

const daySchema = z.object({ day: z.iso.date() });
const idSchema = z.object({ id: z.number().int().positive() });

// POST although it mostly reads: it refreshes feeds and writes the day.
export const openEdition = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) =>
		parseInput(
			daySchema.extend({
				minutes: z.literal([...BUDGETS]).optional(),
				redo: z.boolean().optional(),
			}),
			input,
		),
	)
	.handler(({ data, context }) =>
		guard(() => getEdition(context.user.id, data.day, data)),
	);

export const tickEntry = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) =>
		parseInput(
			daySchema.extend({
				key: z.string().regex(/^(lead|new|later|vault):\d{1,9}$/),
				on: z.boolean(),
			}),
			input,
		),
	)
	.handler(({ data, context }) =>
		guard(() => setEntryDone(context.user.id, data.day, data.key, data.on)),
	);

export const saveFromFeed = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(idSchema, input))
	.handler(({ data, context }) =>
		guard(() => saveFeedItem(context.user.id, data.id)),
	);

export const followSite = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) =>
		parseInput(
			z.object({ address: z.string().trim().min(1).max(2000) }),
			input,
		),
	)
	.handler(({ data, context }) =>
		guard(() => addFollow(context.user.id, data.address)),
	);

export const unfollowSite = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(idSchema, input))
	.handler(({ data, context }) =>
		guard(() => removeFollow(context.user.id, data.id)),
	);
