// Personal access tokens for the browser extension (Settings -> Browser
// extension). Creating, listing and revoking them goes through normal server
// functions, so the session middleware protects them like any other action.
//
// The token itself is generated here, returned ONCE, and only its SHA-256 hash
// is stored (see the `apiTokens` table in `schema.ts`). A hash is enough
// because the token is a random 32-byte secret: there is nothing to "read back"
// and no dictionary attack to worry about, unlike a password.
import { createHash, randomBytes } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import { apiTokens } from "#/db/schema";
import { authMiddleware } from "./auth";
import { guard, parseInput, UserError } from "./errors";

const TOKEN_PREFIX = "trove_";

// SHA-256 of the token, hex. Used for both storing and looking up a token.
export function hashToken(token: string): string {
	return createHash("sha256").update(token).digest("hex");
}

// `trove_` plus 32 random bytes, base64url-encoded. The prefix makes a leaked
// token recognisable in logs and secret scanners; the randomness is what keeps
// it unguessable.
function generateToken(): string {
	return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

// The part shown in the Settings list: enough to recognise a token, too little
// to use it.
function tokenPrefix(token: string): string {
	return token.slice(0, TOKEN_PREFIX.length + 6);
}

// GET: the token list. The hash is never selected, so it cannot leak through
// the page (or the server function's JSON response).
export const listApiTokens = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(() =>
		guard(() =>
			db
				.select({
					id: apiTokens.id,
					name: apiTokens.name,
					tokenPrefix: apiTokens.tokenPrefix,
					createdAt: apiTokens.createdAt,
					lastUsedAt: apiTokens.lastUsedAt,
				})
				.from(apiTokens)
				.orderBy(desc(apiTokens.id)),
		),
	);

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
	.handler(({ data }) =>
		guard(async () => {
			const token = generateToken();
			const [created] = await db
				.insert(apiTokens)
				.values({
					name: data.name,
					tokenHash: hashToken(token),
					tokenPrefix: tokenPrefix(token),
				})
				.returning({
					id: apiTokens.id,
					name: apiTokens.name,
					tokenPrefix: apiTokens.tokenPrefix,
					createdAt: apiTokens.createdAt,
					lastUsedAt: apiTokens.lastUsedAt,
				});
			if (!created) throw new UserError("Could not create the token");
			return { ...created, token };
		}),
	);

const deleteTokenSchema = z.object({
	id: z.number().int().positive("Invalid token id"),
});

// POST: revoke a token. Deleting an id that is already gone is harmless, so
// the call is safe to repeat (same pattern as deleting a bookmark).
export const deleteApiToken = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(deleteTokenSchema, input))
	.handler(({ data }) =>
		guard(async () => {
			await db.delete(apiTokens).where(eq(apiTokens.id, data.id));
			return { id: data.id };
		}),
	);

// Reads `Authorization: Bearer <token>` from an API request and returns the
// token row, or null when the header is missing or the token is unknown. The
// extension's routes have no session cookie, so this is their whole auth check.
export async function authenticateToken(
	request: Request,
): Promise<{ id: number; name: string } | null> {
	const header = request.headers.get("authorization");
	if (!header?.startsWith("Bearer ")) return null;
	const token = header.slice("Bearer ".length).trim();
	if (!token.startsWith(TOKEN_PREFIX)) return null;
	const [row] = await db
		.select({ id: apiTokens.id, name: apiTokens.name })
		.from(apiTokens)
		.where(eq(apiTokens.tokenHash, hashToken(token)));
	return row ?? null;
}

// Stamped on every authenticated call, so Settings can show when a token was
// last used (and whether revoking it would break something).
export async function touchToken(id: number): Promise<void> {
	await db
		.update(apiTokens)
		.set({ lastUsedAt: new Date() })
		.where(eq(apiTokens.id, id));
}
