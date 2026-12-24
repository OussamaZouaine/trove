// Every Daily Dig query, scoped to one owner (see the rule at the top of
// `bookmarks.server.ts`). `dig.ts` wraps these.
import {
	and,
	desc,
	eq,
	inArray,
	isNotNull,
	isNull,
	lt,
	notInArray,
	or,
	sql,
} from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks, digDays } from "#/db/schema.server";
import { countStreak } from "#/lib/dig";

const HAND_SIZE = 3;
// A kept or opened link stays out of the Dig for this long.
const REST_DAYS = 90;

const ownBookmark = (userId: string, id: number) =>
	and(eq(bookmarks.id, id), eq(bookmarks.userId, userId));
const ownDay = (userId: string, day: string) =>
	and(eq(digDays.userId, userId), eq(digDays.day, day));

// What may be dealt: mine, not let go, and not reviewed recently.
function eligible(userId: string, exclude: number[]) {
	const rested = new Date(Date.now() - REST_DAYS * 86_400_000);
	return and(
		eq(bookmarks.userId, userId),
		isNull(bookmarks.archivedAt),
		or(isNull(bookmarks.keptAt), lt(bookmarks.keptAt, rested)),
		or(isNull(bookmarks.lastOpenedAt), lt(bookmarks.lastOpenedAt, rested)),
		exclude.length ? notInArray(bookmarks.id, exclude) : undefined,
	);
}

// Random picks that favour old saves. Never-reviewed rows come first; within a
// group, `-ln(random) / age` is weighted sampling: a link twice as old is twice
// as likely to come up, and nothing is impossible.
function pick(userId: string, count: number, exclude: number[]) {
	return db
		.select()
		.from(bookmarks)
		.where(eligible(userId, exclude))
		.orderBy(
			sql`(${bookmarks.keptAt} is null and ${bookmarks.lastOpenedAt} is null) desc`,
			sql`-ln(1 - random()) / greatest(extract(epoch from (now() - ${bookmarks.createdAt})), 60)`,
		)
		.limit(count);
}

async function readHand(userId: string, day: string) {
	const [hand] = await db.select().from(digDays).where(ownDay(userId, day));
	return hand;
}

async function readStreak(userId: string, today: string) {
	const rows = await db
		.select({ day: digDays.day })
		.from(digDays)
		.where(
			and(
				eq(digDays.userId, userId),
				sql`cardinality(${digDays.bookmarkIds}) > 0 and ${digDays.doneIds} @> ${digDays.bookmarkIds}`,
			),
		)
		.orderBy(desc(digDays.day))
		.limit(1000);
	return countStreak(
		rows.map((row) => row.day),
		today,
	);
}

// Today's hand, dealing (or topping up) it if needed.
export async function dealHand(userId: string, day: string) {
	await db
		.insert(digDays)
		.values({ userId, day, bookmarkIds: [] })
		.onConflictDoNothing();
	const hand = await readHand(userId, day);

	const rows = hand.bookmarkIds.length
		? await db
				.select()
				.from(bookmarks)
				.where(
					and(
						eq(bookmarks.userId, userId),
						inArray(bookmarks.id, hand.bookmarkIds),
					),
				)
		: [];
	const done = new Set(hand.doneIds);
	// Decided cards keep their slot. An undecided one that was deleted or
	// let go somewhere else is dropped and replaced below.
	const kept = hand.bookmarkIds.filter(
		(id) =>
			done.has(id) ||
			rows.some((row) => row.id === id && row.archivedAt === null),
	);
	const fresh =
		kept.length < HAND_SIZE
			? await pick(userId, HAND_SIZE - kept.length, hand.bookmarkIds)
			: [];
	const ids = [...kept, ...fresh.map((row) => row.id)];
	if (ids.join() !== hand.bookmarkIds.join()) {
		await db
			.update(digDays)
			.set({ bookmarkIds: ids })
			.where(ownDay(userId, day));
	}

	const all = [...rows, ...fresh];
	return {
		// Still to decide, in hand order.
		cards: ids
			.filter((id) => !done.has(id))
			.flatMap((id) => all.find((row) => row.id === id) ?? []),
		done: ids.filter((id) => done.has(id)).length,
		total: ids.length,
		streak: await readStreak(userId, day),
	};
}

// How many cards wait today: what `dealHand` would show. Never writes.
export async function countWaiting(userId: string, day: string) {
	const hand = await readHand(userId, day);
	const dealt = hand?.bookmarkIds ?? [];
	const done = dealt.filter((id) => hand.doneIds.includes(id));
	const undecided = dealt.filter((id) => !done.includes(id));
	// Cards deleted or let go since the deal don't count...
	const alive = undecided.length
		? await db
				.select({ id: bookmarks.id })
				.from(bookmarks)
				.where(
					and(
						eq(bookmarks.userId, userId),
						isNull(bookmarks.archivedAt),
						inArray(bookmarks.id, undecided),
					),
				)
		: [];
	// ...but their slots are refilled when the Dig is opened.
	const open = HAND_SIZE - done.length - alive.length;
	const refill =
		open > 0
			? await db
					.select({ id: bookmarks.id })
					.from(bookmarks)
					.where(eligible(userId, dealt))
					.limit(open)
			: [];
	return alive.length + refill.length;
}

// One random old save outside today's hand.
export async function pickSurprise(userId: string, day: string) {
	const hand = await readHand(userId, day);
	const [found] = await pick(userId, 1, hand?.bookmarkIds ?? []);
	return found ?? null;
}

export async function decideCard(
	userId: string,
	day: string,
	id: number,
	action: "open" | "keep" | "letgo",
) {
	const now = new Date();
	await db
		.update(bookmarks)
		.set(
			action === "open"
				? { lastOpenedAt: now }
				: action === "keep"
					? { keptAt: now }
					: // A let-go save must not remind anyone if it is restored.
						{ archivedAt: now, remindAt: null },
		)
		.where(ownBookmark(userId, id));
	// Only cards of the hand count (a surprise card doesn't), and only once.
	await db
		.update(digDays)
		.set({ doneIds: sql`array_append(${digDays.doneIds}, ${id})` })
		.where(
			and(
				ownDay(userId, day),
				sql`${id} = any(${digDays.bookmarkIds})`,
				sql`not ${id} = any(${digDays.doneIds})`,
			),
		);
}

// With `day` (undo right after a swipe) the card also goes back into that day's
// hand.
export async function unarchive(userId: string, id: number, day?: string) {
	await db
		.update(bookmarks)
		.set({ archivedAt: null })
		.where(ownBookmark(userId, id));
	if (day) {
		await db
			.update(digDays)
			.set({ doneIds: sql`array_remove(${digDays.doneIds}, ${id})` })
			.where(ownDay(userId, day));
	}
}

// Newest first, capped so it stays fast; restoring some brings older ones into
// view.
export async function listLetGo(userId: string) {
	const archived = and(
		eq(bookmarks.userId, userId),
		isNotNull(bookmarks.archivedAt),
	);
	const [items, [{ total }]] = await Promise.all([
		db
			.select()
			.from(bookmarks)
			.where(archived)
			.orderBy(desc(bookmarks.archivedAt))
			.limit(200),
		db
			.select({ total: sql<number>`count(*)::int` })
			.from(bookmarks)
			.where(archived),
	]);
	return { items, total };
}
