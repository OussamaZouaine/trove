// Server functions for the admin page, account deletion and the sign-in screen.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	addInvite,
	adminOverview,
	deleteAccount,
	removeInvite,
	setAiEnabled,
	setBlocked,
} from "./access.server";
import { authMiddleware, ownerMiddleware } from "./auth";
import { guard, parseInput } from "./errors";

const emailSchema = z.object({
	email: z.string().trim().pipe(z.email("Enter a valid email address")),
});
const personSchema = z.object({ id: z.string().min(1) });
const toggleSchema = personSchema.extend({ on: z.boolean() });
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
