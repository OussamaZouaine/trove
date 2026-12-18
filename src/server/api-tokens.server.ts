// Server-only token helpers used by `api-tokens.ts` (server functions) and the
// extension's API routes. They use `node:crypto` and the database, so the file
// is named `.server.ts`: TanStack Start's import protection then keeps it out
// of the browser bundle (a browser import would fail the build instead of
// shipping `node:crypto` to the client).
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "#/db/index.server";
import { apiTokens } from "#/db/schema.server";

const TOKEN_PREFIX = "trove_";

// SHA-256 of the token, hex. Used for both storing and looking up a token.
export function hashToken(token: string): string {
	return createHash("sha256").update(token).digest("hex");
}

// `trove_` plus 32 random bytes, base64url-encoded. The prefix makes a leaked
// token recognisable in logs and secret scanners; the randomness is what keeps
// it unguessable.
export function generateToken(): string {
	return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

// The part shown in the Settings list: enough to recognise a token, too little
// to use it.
export function tokenPrefix(token: string): string {
	return token.slice(0, TOKEN_PREFIX.length + 6);
}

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
