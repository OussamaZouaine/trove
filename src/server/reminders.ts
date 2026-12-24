// Server functions for reminders. The queries are in `reminders.server.ts`. Same
// rules as bookmarks.ts: `authMiddleware` on each, input validated here,
// handlers inside `guard`.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isPushEndpoint } from "#/lib/reminders";
import { authMiddleware } from "./auth";
import { guard, parseInput, UserError } from "./errors";
import {
	listReminders,
	removeSubscription,
	saveSubscription,
	sendTest,
	setReminder,
	vapidKeys,
} from "./reminders.server";

const endpointSchema = z
	.string()
	.max(1000)
	.refine(isPushEndpoint, "This browser's push service isn't supported");

export const getReminders = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(({ context }) => guard(() => listReminders(context.user.id)));

// The public half of the key browsers subscribe with; null = not set up.
export const getPushKey = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(() => vapidKeys()?.publicKey ?? null);

export const remindBookmark = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) =>
		parseInput(
			z.object({
				id: z.number().int().positive(),
				// Null cancels.
				at: z.date().nullable(),
			}),
			input,
		),
	)
	.handler(({ data, context }) =>
		guard(async () => {
			const { id, at } = data;
			const ms = at ? at.getTime() - Date.now() : 0;
			if (at && (ms < -60_000 || ms > 2 * 366 * 86_400_000)) {
				throw new UserError("Pick a time in the next two years");
			}
			await setReminder(context.user.id, id, at);
		}),
	);

export const subscribeDevice = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) =>
		parseInput(
			z.object({
				endpoint: endpointSchema,
				p256dh: z.string().min(1).max(200),
				auth: z.string().min(1).max(100),
			}),
			input,
		),
	)
	.handler(({ data, context }) =>
		guard(() => saveSubscription(context.user.id, data)),
	);

export const unsubscribeDevice = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) =>
		parseInput(z.object({ endpoint: z.string().max(1000) }), input),
	)
	.handler(({ data, context }) =>
		guard(() => removeSubscription(context.user.id, data.endpoint)),
	);

export const sendTestNotification = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.handler(({ context }) => guard(() => sendTest(context.user.id)));
