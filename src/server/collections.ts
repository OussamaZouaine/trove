// Server functions for collections (named groups of bookmarks).
// Same shape as bookmarks.ts: GET to read, POST to change, every handler body
// wrapped in `guard`, every input validated on the server.
import { createServerFn } from "@tanstack/react-start";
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
import { z } from "zod";
import { db } from "#/db/index.server";
import { bookmarks, collections } from "#/db/schema.server";
import { authMiddleware } from "./auth";
import { insertCollection } from "./collections.server";
import { guard, parseInput, UserError } from "./errors";

// Every server function here starts with `.middleware([authMiddleware])`: each
// one is a public HTTP endpoint, so each must check the session itself (see
// `auth.ts`). A new function added to this file needs the same line.

// How many thumbnails make up a collection's cover mosaic.
const COVERS = 4;

// Everything the Collections page needs in one call: each collection with how
// many bookmarks it holds and a few images for its cover.
export const getCollections = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(() =>
		guard(async () => {
			// LEFT JOIN so an empty collection still shows up (with a count of 0).
			// Counting `bookmarks.id` (not `*`) ignores the NULL row the join makes
			// for an empty collection.
			const rows = await db
				.select({
					id: collections.id,
					name: collections.name,
					count: sql<number>`count(${bookmarks.id})::int`,
				})
				.from(collections)
				// The archived check sits in the JOIN, not in a WHERE, so a collection
				// whose links were all let go still shows up (with 0).
				.leftJoin(
					bookmarks,
					and(
						eq(bookmarks.collectionId, collections.id),
						isNull(bookmarks.archivedAt),
					),
				)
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
					and(isNotNull(bookmarks.collectionId), isNull(bookmarks.archivedAt)),
				)
				.orderBy(desc(bookmarks.createdAt));

			const covers = new Map<number, string[]>();
			for (const { collectionId, image } of images) {
				// Favicons are tiny; stretched over a cover tile they turn into blurry
				// blobs (same reason bookmark cards show them small), so skip them.
				if (collectionId === null || !image) continue;
				if (image.includes("google.com/s2/favicons")) continue;
				const list = covers.get(collectionId) ?? [];
				if (list.length < COVERS) list.push(image);
				covers.set(collectionId, list);
			}

			return rows.map((row) => ({ ...row, covers: covers.get(row.id) ?? [] }));
		}),
	);

// Just id + name of every collection, A to Z: feeds the "Move to..." menu on
// each card. Separate from `getCollections` because it needs no counts or covers.
export const getCollectionNames = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(() =>
		guard(() =>
			db
				.select({ id: collections.id, name: collections.name })
				.from(collections)
				.orderBy(asc(collections.name)),
		),
	);

// One definition of a valid name, shared by create and rename so the rules
// can't drift apart.
const nameField = z
	.string()
	.trim()
	.min(1, "Give the collection a name")
	.max(60, "Keep the name under 60 characters");

// Exported because the extension's API route (`routes/api/extension/collections.ts`)
// validates the same way; the two entry points must never drift apart.
export const createCollectionSchema = z.object({ name: nameField });

export const createCollection = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(createCollectionSchema, input))
	.handler(({ data }) => guard(() => insertCollection(data.name)));

const idSchema = z.object({
	id: z.number().int().positive("Invalid collection id"),
});

export const deleteCollection = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(idSchema, input))
	.handler(({ data }) =>
		guard(async () => {
			// The foreign key is `ON DELETE SET NULL`, so the bookmarks inside are
			// kept and simply become uncollected.
			await db.delete(collections).where(eq(collections.id, data.id));
			return { id: data.id };
		}),
	);

const renameSchema = z.object({
	id: z.number().int().positive("Invalid collection id"),
	name: nameField,
});

export const renameCollection = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(renameSchema, input))
	.handler(({ data }) =>
		guard(async () => {
			try {
				const [updated] = await db
					.update(collections)
					.set({ name: data.name })
					.where(eq(collections.id, data.id))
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
		}),
	);

// Move a bookmark into a collection, or out of any (`collectionId: null`).
const moveSchema = z.object({
	bookmarkId: z.number().int().positive("Invalid bookmark id"),
	collectionId: z.number().int().positive("Invalid collection id").nullable(),
});

export const setBookmarkCollection = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(moveSchema, input))
	.handler(({ data }) =>
		guard(async () => {
			if (data.collectionId !== null) {
				// Check first so a deleted collection (say, from another tab) gives a
				// readable message instead of a foreign-key failure.
				const [found] = await db
					.select({ id: collections.id })
					.from(collections)
					.where(eq(collections.id, data.collectionId));
				if (!found) throw new UserError("That collection no longer exists");
			}
			await db
				.update(bookmarks)
				.set({ collectionId: data.collectionId })
				.where(eq(bookmarks.id, data.bookmarkId));
			return data;
		}),
	);

// One collection by id, for the detail page header. Returns null (not an error)
// when it doesn't exist so the route can answer with a proper "not found".
export const getCollection = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(idSchema, input))
	.handler(({ data }) =>
		guard(async () => {
			const [found] = await db
				.select({ id: collections.id, name: collections.name })
				.from(collections)
				.where(eq(collections.id, data.id));
			return found ?? null;
		}),
	);

// Move many bookmarks at once (the board's select mode). One UPDATE with
// `id IN (...)` instead of one request per bookmark. The cap only stops absurd
// requests; the board can hold a few thousand loaded cards.
const bulkMoveSchema = z.object({
	bookmarkIds: z
		.array(z.number().int().positive())
		.min(1, "Select at least one bookmark")
		.max(5000, "Select fewer bookmarks at a time"),
	collectionId: z.number().int().positive("Invalid collection id").nullable(),
});

export const setBookmarksCollection = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(bulkMoveSchema, input))
	.handler(({ data }) =>
		guard(async () => {
			if (data.collectionId !== null) {
				const [found] = await db
					.select({ id: collections.id })
					.from(collections)
					.where(eq(collections.id, data.collectionId));
				if (!found) throw new UserError("That collection no longer exists");
			}
			await db
				.update(bookmarks)
				.set({ collectionId: data.collectionId })
				.where(inArray(bookmarks.id, data.bookmarkIds));
			return { moved: data.bookmarkIds.length };
		}),
	);
