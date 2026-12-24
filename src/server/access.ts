// Server functions for the admin page, account deletion and the sign-in screen.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { MAX_AI_DAILY_LIMIT } from "#/lib/access";
import {
	addInvite,
	adminOverview,
	deleteAccount,
	removeInvite,
	setAiEnabled,
	setBlocked,
	setDefaultLimit,
	setPersonLimit,
} from "./access.server";
import { authMiddleware, ownerMiddleware } from "./auth";
import { guard, parseInput } from "./errors";

const emailSchema = z.object({
	email: z.string().trim().pipe(z.email("Enter a valid email address")),
});
const personSchema = z.object({ id: z.string().min(1) });
const toggleSchema = personSchema.extend({ on: z.boolean() });
const limitSchema = z.number().int().min(0).max(MAX_AI_DAILY_LIMIT);
const defaultLimitSchema = z.object({ limit: limitSchema });
const personLimitSchema = personSchema.extend({
	limit: limitSchema.nullable(),
});
const deleteSchema = personSchema.extend({ email: z.string() });
const ownEmailSchema = z.object({ email: z.string() });

// Public: the sign-in page asks before showing the Google button.
export const getSignInOptions = createServerFn({ method: "GET" }).handler(
	async () => {
		const { googleEnabled } = await import("#/lib/auth.server");
		return { google: googleEnabled };
	},
);

export const getAdminOverview = createServerFn({ method: "GET" })
	.middleware([ownerMiddleware])
	.handler(() => guard(() => adminOverview()));

export const invitePerson = createServerFn({ method: "POST" })
	.middleware([ownerMiddleware])
	.validator((input: unknown) => parseInput(emailSchema, input))
	.handler(({ data }) => guard(() => addInvite(data.email)));

export const cancelInvite = createServerFn({ method: "POST" })
	.middleware([ownerMiddleware])
	.validator((input: unknown) => parseInput(emailSchema, input))
	.handler(({ data }) => guard(() => removeInvite(data.email)));

export const setPersonAi = createServerFn({ method: "POST" })
	.middleware([ownerMiddleware])
	.validator((input: unknown) => parseInput(toggleSchema, input))
	.handler(({ data }) => guard(() => setAiEnabled(data.id, data.on)));

export const setDefaultAiLimit = createServerFn({ method: "POST" })
	.middleware([ownerMiddleware])
	.validator((input: unknown) => parseInput(defaultLimitSchema, input))
	.handler(({ data }) => guard(() => setDefaultLimit(data.limit)));

export const setPersonAiLimit = createServerFn({ method: "POST" })
	.middleware([ownerMiddleware])
	.validator((input: unknown) => parseInput(personLimitSchema, input))
	.handler(({ data }) => guard(() => setPersonLimit(data.id, data.limit)));

// Its own request, so the page never waits for Google.
export const getGeminiKeyStatus = createServerFn({ method: "GET" })
	.middleware([ownerMiddleware])
	.handler(async () => {
		const { checkGeminiKey } = await import("./enrich.server");
		return checkGeminiKey();
	});

export const setPersonBlocked = createServerFn({ method: "POST" })
	.middleware([ownerMiddleware])
	.validator((input: unknown) => parseInput(toggleSchema, input))
	.handler(({ data }) => guard(() => setBlocked(data.id, data.on)));

export const deletePerson = createServerFn({ method: "POST" })
	.middleware([ownerMiddleware])
	.validator((input: unknown) => parseInput(deleteSchema, input))
	.handler(({ data }) => guard(() => deleteAccount(data.id, data.email)));

export const deleteMyAccount = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(ownEmailSchema, input))
	.handler(({ data, context }) =>
		guard(() => deleteAccount(context.user.id, data.email)),
	);
