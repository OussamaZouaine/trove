// The "Later" queue: saves marked to watch or read. It is a mark on the
// bookmark (`queuedAt`), not a list of its own, so nothing is duplicated and
// "Done" never removes the save.
//
// Server-only; the server functions live in `queue.ts`.
import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks } from "#/db/schema.server";
import { UserError } from "./errors";
import { measure } from "./measure.server";
import { takeSlot } from "./rate-limit.server";

// Let-go rows stay out, like everywhere else.
function queued(userId: string) {
	return and(
		eq(bookmarks.userId, userId),
		isNull(bookmarks.archivedAt),
		isNotNull(bookmarks.queuedAt),
	);
}

export function listQueue(userId: string) {
	return db
		.select()
		.from(bookmarks)
		.where(queued(userId))
		.orderBy(desc(bookmarks.queuedAt), desc(bookmarks.id));
}

export async function countQueue(userId: string) {
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(bookmarks)
		.where(queued(userId));
	return count;
}

// Over the limit the save is still queued, only without a length.
async function measureWithinLimit(
	userId: string,
	row: Parameters<typeof measure>[0],
) {
	try {
		takeSlot("measure", userId);
	} catch {
		return null;
	}
	return measure(row);
}

// `at` is only for Undo, which puts a card back where it was in the list.
export async function setQueued(
	userId: string,
	id: number,
	on: boolean,
	at = new Date(),
) {
	const [row] = await db
		.update(bookmarks)
		.set({ queuedAt: on ? at : null })
		.where(and(eq(bookmarks.id, id), eq(bookmarks.userId, userId)))
		.returning();
	if (!row) throw new UserError("That bookmark no longer exists");

	// Measured when first queued (and again only if that found nothing). It
	// costs one page fetch, so saving a link stays as fast as before.
	if (on && row.durationSeconds === null) {
		const seconds = await measureWithinLimit(userId, row);
		if (seconds !== null) {
			await db
				.update(bookmarks)
				.set({ durationSeconds: seconds })
				.where(and(eq(bookmarks.id, id), eq(bookmarks.userId, userId)));
		}
	}
	return row;
}

// Where a video was left (null = from the start). The player also knows the
// video's length, which fills the gap when `measure` could not.
export async function savePosition(
	userId: string,
	id: number,
	position: number | null,
	duration: number,
) {
	await db
		.update(bookmarks)
		.set({
			positionSeconds: position,
			durationSeconds: sql`coalesce(${bookmarks.durationSeconds}, ${duration})`,
		})
		.where(and(eq(bookmarks.id, id), eq(bookmarks.userId, userId)));
}
