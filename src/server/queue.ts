// Server functions for the "Later" queue. The queries are in `queue.server.ts`.
// Same rules as bookmarks.ts: `authMiddleware` on each, input validated here,
// handlers inside `guard`.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "./auth";
import { guard, parseInput } from "./errors";
import { countQueue, listQueue, savePosition, setQueued } from "./queue.server";

export const getQueue = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(({ context }) => guard(() => listQueue(context.user.id)));

// For the sidebar badge.
export const getQueueCount = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(({ context }) => guard(() => countQueue(context.user.id)));

const queueSchema = z.object({
	id: z.number().int().positive(),
	on: z.boolean(),
	// Sent by Undo only.
	at: z.date().optional(),
});

// Sent by the video player while it plays and when it closes.
export const saveVideoPosition = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) =>
		parseInput(
			z.object({
				id: z.number().int().positive(),
				position: z.number().int().min(0).max(1_000_000).nullable(),
				duration: z.number().int().min(1).max(1_000_000),
			}),
			input,
		),
	)
	.handler(({ data, context }) =>
		guard(() =>
			savePosition(context.user.id, data.id, data.position, data.duration),
		),
	);

export const queueBookmark = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(queueSchema, input))
	.handler(({ data, context }) =>
		guard(async () => {
			await setQueued(context.user.id, data.id, data.on, data.at);
			return { id: data.id };
		}),
	);
