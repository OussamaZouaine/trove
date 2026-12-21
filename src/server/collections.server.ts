// Collection writes shared by `createCollection` (session cookie) and the
// browser extension's API route (personal access token). Server-only (drizzle),
// so it lives in a `.server.ts` module for import protection.
import { db } from "#/db/index.server";
import { collections } from "#/db/schema.server";
import { UserError } from "./errors";

// The unique constraint on `name` is the real guard; `onConflictDoNothing`
// turns a clash into an empty result so we can answer in plain words.
export async function insertCollection(name: string) {
	const [created] = await db
		.insert(collections)
		.values({ name })
		.onConflictDoNothing({ target: collections.name })
		.returning();
	if (!created) {
		throw new UserError("You already have a collection with that name");
	}
	return created;
}
