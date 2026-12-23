// Every collection query, scoped to one owner (see the rule at the top of
// `bookmarks.server.ts`). `collections.ts` and the extension's API route wrap
// these. Server-only (drizzle), so it lives in a `.server.ts` module.
import {
	and,
	asc,
	desc,
	eq,
	inArray,
	isNotNull,
	isNull,
	sql,
} from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks, collections } from "#/db/schema.server";
import type { FolderColorId } from "#/lib/folder-colors";
import { UserError } from "./errors";

// How many thumbnails make up a collection's cover mosaic.
const COVERS = 4;

// "This collection, if it is mine."
const own = (userId: string, id: number) =>
	and(eq(collections.id, id), eq(collections.userId, userId));

// Everything the Collections page needs in one call: each collection with how
// many bookmarks it holds and a few images for its cover.
export async function listCollections(userId: string) {
	// LEFT JOIN so an empty collection still shows up (with a count of 0).
	// Counting `bookmarks.id` (not `*`) ignores the NULL row the join makes
	// for an empty collection.
	const rows = await db
		.select({
			id: collections.id,
			name: collections.name,
			color: collections.color,
			count: sql<number>`count(${bookmarks.id})::int`,
		})
		.from(collections)
		// The archived check sits in the JOIN, not in a WHERE, so a collection
		// whose links were all let go still shows up (with 0).
		.leftJoin(
			bookmarks,
			and(
				eq(bookmarks.collectionId, collections.id),
				eq(bookmarks.userId, userId),
				isNull(bookmarks.archivedAt),
			),
		)
		.where(eq(collections.userId, userId))
		.groupBy(collections.id)
		.orderBy(desc(collections.createdAt));

	// Covers: one query for the images of every collected bookmark, newest
	// first, then keep the first few per collection in JS. Simple, and fine
	// at the size of a personal board.
	const images = await db
		.select({
			collectionId: bookmarks.collectionId,
			image: bookmarks.image,
		})
		.from(bookmarks)
		.where(
			and(
				eq(bookmarks.userId, userId),
				isNotNull(bookmarks.collectionId),
				isNull(bookmarks.archivedAt),
			),
		)
		.orderBy(desc(bookmarks.createdAt));

	const covers = new Map<number, string[]>();
	for (const { collectionId, image } of images) {
		// Favicons are tiny; stretched over a cover tile they turn into blurry
		// blobs (same reason bookmark cards show them small), so skip them.
		if (collectionId === null || !image) continue;
		if (image.includes("google.com/s2/favicons")) continue;
		const list = covers.get(collectionId) ?? [];
		// Two links can share a preview image; show it once.
		if (list.length < COVERS && !list.includes(image)) list.push(image);
		covers.set(collectionId, list);
	}

	return rows.map((row) => ({ ...row, covers: covers.get(row.id) ?? [] }));
}

// What pickers and the page header draw, A to Z.
export function listCollectionNames(userId: string) {
	return db
		.select({
			id: collections.id,
			name: collections.name,
			color: collections.color,
		})
		.from(collections)
		.where(eq(collections.userId, userId))
		.orderBy(asc(collections.name));
}

export async function findCollection(userId: string, id: number) {
	const [found] = await db
		.select({
			id: collections.id,
			name: collections.name,
			color: collections.color,
		})
		.from(collections)
		.where(own(userId, id));
	return found ?? null;
}

// The unique constraint on (owner, name) is the real guard;
// `onConflictDoNothing` turns a clash into an empty result so we can answer in
// plain words.
export async function insertCollection(
	userId: string,
	name: string,
	color?: FolderColorId,
) {
	const [created] = await db
		.insert(collections)
		.values({ userId, name, color })
		.onConflictDoNothing({ target: [collections.userId, collections.name] })
		.returning();
	if (!created) {
		throw new UserError("You already have a collection with that name");
	}
	return created;
}

// The foreign key is `ON DELETE SET NULL`, so the bookmarks inside are kept and
// simply become uncollected.
export async function removeCollection(userId: string, id: number) {
	await db.delete(collections).where(own(userId, id));
}

export async function updateCollectionName(
	userId: string,
	id: number,
	name: string,
	color?: FolderColorId,
) {
	try {
		const [updated] = await db
			.update(collections)
			// Drizzle leaves an undefined column alone.
			.set({ name, color })
			.where(own(userId, id))
			.returning({ id: collections.id, name: collections.name });
		if (!updated) throw new UserError("That collection no longer exists");
		return updated;
	} catch (error) {
		// Postgres error 23505 = unique violation: another collection already
		// has this name. (Drizzle may wrap the driver error in `cause`.)
		const code =
			(error as { code?: string }).code ??
			(error as { cause?: { code?: string } }).cause?.code;
		if (code === "23505") {
			throw new UserError("You already have a collection with that name");
		}
		throw error;
	}
}

// Move bookmarks into a collection, or out of any (`collectionId: null`). Both
// sides are checked: the target must be mine, and only my rows move. Returns how
// many actually did.
export async function moveBookmarks(
	userId: string,
	bookmarkIds: number[],
	collectionId: number | null,
) {
	// Check first so a deleted collection (say, from another tab) gives a
	// readable message instead of a foreign-key failure.
	if (collectionId !== null && !(await findCollection(userId, collectionId))) {
		throw new UserError("That collection no longer exists");
	}
	const moved = await db
		.update(bookmarks)
		.set({ collectionId })
		.where(
			and(inArray(bookmarks.id, bookmarkIds), eq(bookmarks.userId, userId)),
		)
		.returning({ id: bookmarks.id });
	return moved.length;
}
