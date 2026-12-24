// The "Later" queue: saves marked to watch or read. It is a mark on the
// bookmark (`queuedAt`), not a list of its own, so nothing is duplicated and
// "Done" never removes the save.
//
// Server-only; the server functions live in `queue.ts`.
import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks } from "#/db/schema.server";
import { UserError } from "./errors";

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
	return row;
}
