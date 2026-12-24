// Server-only token helpers used by `api-tokens.ts` (server functions) and the
// extension's API routes. They use `node:crypto` and the database, so the file
// is named `.server.ts`: TanStack Start's import protection then keeps it out
// of the browser bundle (a browser import would fail the build instead of
// shipping `node:crypto` to the client).
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "#/db/index.server";
import { apiTokens, user } from "#/db/schema.server";
import { markSeen } from "./access.server";
import { UserError } from "./errors";

const TOKEN_PREFIX = "trove_";

// What Settings may see of a token. The hash is never selected, so it cannot
// leak through the page (or the server function's JSON response).
const publicColumns = {
	id: apiTokens.id,
	name: apiTokens.name,
	tokenPrefix: apiTokens.tokenPrefix,
	createdAt: apiTokens.createdAt,
	lastUsedAt: apiTokens.lastUsedAt,
};

export function listTokens(userId: string) {
	return db
		.select(publicColumns)
		.from(apiTokens)
		.where(eq(apiTokens.userId, userId))
		.orderBy(desc(apiTokens.id));
}

// Returns the plain token exactly once; only its hash is stored.
export async function createToken(userId: string, name: string) {
	const token = generateToken();
	const [created] = await db
		.insert(apiTokens)
		.values({
			userId,
			name,
			tokenHash: hashToken(token),
			tokenPrefix: tokenPrefix(token),
		})
		.returning(publicColumns);
	if (!created) throw new UserError("Could not create the token");
	return { ...created, token };
}

export async function revokeToken(userId: string, id: number) {
	await db
		.delete(apiTokens)
		.where(and(eq(apiTokens.id, id), eq(apiTokens.userId, userId)));
}

// SHA-256 of the token, hex. Used for both storing and looking up a token.
function hashToken(token: string): string {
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

// Reads `Authorization: Bearer <token>` from an API request and returns the
// token row, or null when the header is missing or the token is unknown. The
// extension's routes have no session cookie, so this is their whole auth check,
// and the row's `userId` is whose library they work on.
export async function authenticateToken(
	request: Request,
): Promise<{ id: number; userId: string } | null> {
	const header = request.headers.get("authorization");
	if (!header?.startsWith("Bearer ")) return null;
	const token = header.slice("Bearer ".length).trim();
	if (!token.startsWith(TOKEN_PREFIX)) return null;
	// The join makes blocking someone cut off their extension too.
	const [row] = await db
		.select({ id: apiTokens.id, userId: apiTokens.userId })
		.from(apiTokens)
		.innerJoin(user, eq(user.id, apiTokens.userId))
		.where(
			and(eq(apiTokens.tokenHash, hashToken(token)), eq(user.blocked, false)),
		);
	if (row) await markSeen(row.userId);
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
