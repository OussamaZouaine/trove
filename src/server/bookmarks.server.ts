// The insert itself, shared by `addBookmark` (session cookie) and the browser
// extension's API route (personal access token). Keeping it in one place means
// duplicates, SSRF checks, URL cleaning and metadata behave identically no
// matter how a link arrives.
//
// Server-only (drizzle, cheerio), so it lives in a `.server.ts` module: the
// import-protection plugin keeps this file out of the browser bundle even though
// `bookmarks.ts` (which exports the server functions) is imported by the client.
import { eq } from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks, collections } from "#/db/schema.server";
import { UserError } from "./errors";
import { getMetadata } from "./metadata.server";
import { assertPublicUrl } from "./ssrf.server";

// Deleted rows kept for the "Undo" toast. Held here so the browser only sends
// back an id, never row contents (a forged embedUrl would end up in an iframe).
// In memory, so a redeploy within the window loses the undo; more than one app
// instance would need a column instead.
const UNDO_WINDOW_MS = 5 * 60_000;
const recentlyDeleted = new Map<number, typeof bookmarks.$inferSelect>();

export async function removeBookmark(id: number) {
	const [row] = await db
		.delete(bookmarks)
		.where(eq(bookmarks.id, id))
		.returning();
	if (!row) return;
	recentlyDeleted.set(id, row);
	setTimeout(() => recentlyDeleted.delete(id), UNDO_WINDOW_MS).unref();
}

export async function undoRemoveBookmark(id: number) {
	const row = recentlyDeleted.get(id);
	if (!row) throw new UserError("It's too late to undo that delete");

	// Its collection may have been deleted in the meantime.
	const [collection] = row.collectionId
		? await db
				.select({ id: collections.id })
				.from(collections)
				.where(eq(collections.id, row.collectionId))
		: [];
	const [restored] = await db
		.insert(bookmarks)
		.values({ ...row, collectionId: collection?.id ?? null })
		.onConflictDoNothing()
		.returning({ id: bookmarks.id });
	recentlyDeleted.delete(id);
	if (!restored) throw new UserError("You already saved this link again");
}

export async function saveBookmark(
	url: string,
	collectionId?: number,
): Promise<typeof bookmarks.$inferSelect> {
	// Refuse localhost and private-network addresses up front (SSRF, see
	// ssrf.server.ts). The error message is safe to show: it names no internals.
	await assertPublicUrl(new URL(url));

	// A collection that was deleted in another tab would otherwise fail on
	// the foreign key; check first so the message is readable.
	if (collectionId !== undefined) {
		const [found] = await db
			.select({ id: collections.id })
			.from(collections)
			.where(eq(collections.id, collectionId));
		if (!found) throw new UserError("That collection no longer exists");
	}

	// Check for a duplicate BEFORE fetching metadata: the fetch can take up
	// to ~8s, and there is no point downloading a page we already have.
	const existing = await db
		.select({ id: bookmarks.id, archivedAt: bookmarks.archivedAt })
		.from(bookmarks)
		.where(eq(bookmarks.url, url))
		.limit(1);
	const [duplicate] = existing;
	if (duplicate?.archivedAt) {
		// Saving a let-go link again is how you take it back.
		const [restored] = await db
			.update(bookmarks)
			.set({ archivedAt: null, ...(collectionId && { collectionId }) })
			.where(eq(bookmarks.id, duplicate.id))
			.returning();
		return restored;
	}
	if (duplicate) {
		throw new UserError("You already saved this link");
	}

	// Fetch the preview data BEFORE inserting so the row is written once,
	// already complete. `getMetadata` never throws, so a broken site can't
	// block saving. The cost: "Add" waits for that fetch (at most ~8s).
	const metadata = await getMetadata(url);

	// The check above can lose a race (two tabs adding the same link at the
	// same moment). `onConflictDoNothing` turns the database's unique
	// constraint into an empty result instead of a crash, so we can still
	// answer with the same friendly message.
	const [created] = await db
		.insert(bookmarks)
		.values({
			url,
			...metadata,
			collectionId: collectionId ?? null,
		})
		.onConflictDoNothing({ target: bookmarks.url })
		.returning();
	if (!created) {
		throw new UserError("You already saved this link");
	}
	return created;
}
