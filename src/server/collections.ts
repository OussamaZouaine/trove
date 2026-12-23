// Server functions for collections (named groups of bookmarks). The queries are
// in `collections.server.ts`. Same shape as bookmarks.ts: GET to read, POST to
// change, every handler body wrapped in `guard`, every input validated here.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { FOLDER_COLOR_IDS } from "#/lib/folder-colors";
import { authMiddleware } from "./auth";
import {
	findCollection,
	insertCollection,
	listCollectionNames,
	listCollections,
	moveBookmarks,
	removeCollection,
	updateCollectionName,
} from "./collections.server";
import { guard, parseInput } from "./errors";

// Every server function here starts with `.middleware([authMiddleware])`: each
// one is a public HTTP endpoint, so each must check the session itself (see
// `auth.ts`). A new function added to this file needs the same line.

export const getCollections = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(({ context }) => guard(() => listCollections(context.user.id)));

// Feeds the "Move to..." menu on each card. Separate from `getCollections`
// because it needs no counts or covers.
export const getCollectionNames = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(({ context }) => guard(() => listCollectionNames(context.user.id)));

// One definition of a valid name, shared by create and rename so the rules
// can't drift apart.
const nameField = z
	.string()
	.trim()
	.min(1, "Give the collection a name")
	.max(60, "Keep the name under 60 characters");

// Exported because the extension's API route (`routes/api/extension/collections.ts`)
// validates the same way; the two entry points must never drift apart.
const colorField = z.enum(FOLDER_COLOR_IDS).optional();

export const createCollectionSchema = z.object({
	name: nameField,
	color: colorField,
});

export const createCollection = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(createCollectionSchema, input))
	.handler(({ data, context }) =>
		guard(() => insertCollection(context.user.id, data.name, data.color)),
	);

const idSchema = z.object({
	id: z.number().int().positive("Invalid collection id"),
});

export const deleteCollection = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(idSchema, input))
	.handler(({ data, context }) =>
		guard(async () => {
			await removeCollection(context.user.id, data.id);
			return { id: data.id };
		}),
	);

const renameSchema = z.object({
	id: z.number().int().positive("Invalid collection id"),
	name: nameField,
	color: colorField,
});

export const renameCollection = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(renameSchema, input))
	.handler(({ data, context }) =>
		guard(() =>
			updateCollectionName(context.user.id, data.id, data.name, data.color),
		),
	);

// Move a bookmark into a collection, or out of any (`collectionId: null`).
const moveSchema = z.object({
	bookmarkId: z.number().int().positive("Invalid bookmark id"),
	collectionId: z.number().int().positive("Invalid collection id").nullable(),
});

export const setBookmarkCollection = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(moveSchema, input))
	.handler(({ data, context }) =>
		guard(async () => {
			await moveBookmarks(
				context.user.id,
				[data.bookmarkId],
				data.collectionId,
			);
			return data;
		}),
	);

// One collection by id, for the detail page header. Returns null (not an error)
// when it doesn't exist so the route can answer with a proper "not found".
export const getCollection = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(idSchema, input))
	.handler(({ data, context }) =>
		guard(() => findCollection(context.user.id, data.id)),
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
	.handler(({ data, context }) =>
		guard(async () => ({
			moved: await moveBookmarks(
				context.user.id,
				data.bookmarkIds,
				data.collectionId,
			),
		})),
	);
