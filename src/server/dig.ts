// Server functions for the Daily Dig: deal today's three cards, record what was
// decided about each, and the Let go list. The queries are in `dig.server.ts`.
//
// Same rules as bookmarks.ts: every function has `authMiddleware` (each one is a
// public HTTP endpoint), input is validated here, handlers run inside `guard`.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "./auth";
import {
	countWaiting,
	dealHand,
	decideCard,
	listLetGo,
	pickSurprise,
	unarchive,
} from "./dig.server";
import { guard, parseInput } from "./errors";

// The browser says what day it is, because only it knows the visitor's timezone.
const daySchema = z.object({ day: z.iso.date() });
const idSchema = z.object({ id: z.number().int().positive() });

// POST although it mostly reads: the first call of a day writes the hand.
export const dealDig = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(daySchema, input))
	.handler(({ data, context }) =>
		guard(() => dealHand(context.user.id, data.day)),
	);

// For the sidebar badge.
export const getDigWaiting = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(daySchema, input))
	.handler(({ data, context }) =>
		guard(() => countWaiting(context.user.id, data.day)),
	);

// "Surprise me".
export const getSurprise = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(daySchema, input))
	.handler(({ data, context }) =>
		guard(() => pickSurprise(context.user.id, data.day)),
	);

const decideSchema = daySchema.extend({
	id: z.number().int().positive(),
	action: z.enum(["open", "keep", "letgo"]),
});

export const decideDig = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(decideSchema, input))
	.handler(({ data, context }) =>
		guard(async () => {
			await decideCard(context.user.id, data.day, data.id, data.action);
			return { id: data.id };
		}),
	);

// Undo / Restore.
export const restoreBookmark = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) =>
		parseInput(idSchema.extend({ day: z.iso.date().optional() }), input),
	)
	.handler(({ data, context }) =>
		guard(async () => {
			await unarchive(context.user.id, data.id, data.day);
			return { id: data.id };
		}),
	);

// The Let go page.
export const getLetGo = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(({ context }) => guard(() => listLetGo(context.user.id)));
