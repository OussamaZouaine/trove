// Personal access tokens for the browser extension (Settings -> Browser
// extension). Creating, listing and revoking them goes through normal server
// functions, so the session middleware protects them like any other action.
//
// The token itself is generated on the server (see api-tokens.server.ts),
// returned ONCE, and only its SHA-256 hash is stored (see the `apiTokens` table
// in schema.server.ts). A hash is enough because the token is a random 32-byte
// secret: there is nothing to "read back" and no dictionary attack to worry
// about, unlike a password.
//
// Plain helpers that use `node:crypto` or the database live in
// `api-tokens.server.ts`, not here: this file is in the client's import graph
// (Settings calls its server functions), and anything server-only left at the
// top level would be pulled into the browser bundle.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createToken, listTokens, revokeToken } from "./api-tokens.server";
import { authMiddleware } from "./auth";
import { guard, parseInput } from "./errors";

export const listApiTokens = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(({ context }) => guard(() => listTokens(context.user.id)));

const createTokenSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, "Give the token a name")
		.max(60, "Keep the name under 60 characters"),
});

// POST: create a token. Returns the plain token exactly once; the caller shows
// it and then forgets it (only the hash remains).
export const createApiToken = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(createTokenSchema, input))
	.handler(({ data, context }) =>
		guard(() => createToken(context.user.id, data.name)),
	);

const deleteTokenSchema = z.object({
	id: z.number().int().positive("Invalid token id"),
});

// POST: revoke a token. Deleting an id that is already gone is harmless, so
// the call is safe to repeat (same pattern as deleting a bookmark).
export const deleteApiToken = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(deleteTokenSchema, input))
	.handler(({ data, context }) =>
		guard(async () => {
			await revokeToken(context.user.id, data.id);
			return { id: data.id };
		}),
	);
