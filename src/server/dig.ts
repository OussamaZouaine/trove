// Server functions for the Daily Dig: deal today's three cards, record what was
// decided about each, and the Let go list.
//
// Same rules as bookmarks.ts: every function has `authMiddleware` (each one is a
// public HTTP endpoint), input is validated here, handlers run inside `guard`.
import { createServerFn } from "@tanstack/react-start";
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
import { z } from "zod";
import { db } from "#/db/index.server";
import { bookmarks, digDays } from "#/db/schema.server";
import { countStreak } from "#/lib/dig";
import { authMiddleware } from "./auth";
import { guard, parseInput } from "./errors";

const HAND_SIZE = 3;
// A kept or opened link stays out of the Dig for this long.
const REST_DAYS = 90;

// The browser says what day it is, because only it knows the visitor's timezone.
const daySchema = z.object({ day: z.iso.date() });
const idSchema = z.object({ id: z.number().int().positive() });

// What may be dealt: not let go, and not reviewed recently.
function eligible(exclude: number[]) {
	const rested = new Date(Date.now() - REST_DAYS * 86_400_000);
	return and(
		isNull(bookmarks.archivedAt),
		or(isNull(bookmarks.keptAt), lt(bookmarks.keptAt, rested)),
		or(isNull(bookmarks.lastOpenedAt), lt(bookmarks.lastOpenedAt, rested)),
		exclude.length ? notInArray(bookmarks.id, exclude) : undefined,
	);
}

// Random picks that favour old saves. Never-reviewed rows come first; within a
// group, `-ln(random) / age` is weighted sampling: a link twice as old is twice
// as likely to come up, and nothing is impossible.
function pick(count: number, exclude: number[]) {
	return db
		.select()
		.from(bookmarks)
		.where(eligible(exclude))
		.orderBy(
			sql`(${bookmarks.keptAt} is null and ${bookmarks.lastOpenedAt} is null) desc`,
			sql`-ln(1 - random()) / greatest(extract(epoch from (now() - ${bookmarks.createdAt})), 60)`,
		)
		.limit(count);
}

async function readStreak(today: string) {
	const rows = await db
		.select({ day: digDays.day })
		.from(digDays)
		.where(
			sql`cardinality(${digDays.bookmarkIds}) > 0 and ${digDays.doneIds} @> ${digDays.bookmarkIds}`,
		)
		.orderBy(desc(digDays.day))
		.limit(1000);
	return countStreak(
		rows.map((row) => row.day),
		today,
	);
}

// POST although it mostly reads: the first call of a day writes the hand.
export const dealDig = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(daySchema, input))
	.handler(({ data }) =>
		guard(async () => {
			await db
				.insert(digDays)
				.values({ day: data.day, bookmarkIds: [] })
				.onConflictDoNothing();
			const [hand] = await db
				.select()
				.from(digDays)
				.where(eq(digDays.day, data.day));

			const rows = hand.bookmarkIds.length
				? await db
						.select()
						.from(bookmarks)
						.where(inArray(bookmarks.id, hand.bookmarkIds))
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
					? await pick(HAND_SIZE - kept.length, hand.bookmarkIds)
					: [];
			const ids = [...kept, ...fresh.map((row) => row.id)];
			if (ids.join() !== hand.bookmarkIds.join()) {
				await db
					.update(digDays)
					.set({ bookmarkIds: ids })
					.where(eq(digDays.day, data.day));
			}

			const all = [...rows, ...fresh];
			return {
				// Still to decide, in hand order.
				cards: ids
					.filter((id) => !done.has(id))
					.flatMap((id) => all.find((row) => row.id === id) ?? []),
				done: ids.filter((id) => done.has(id)).length,
				total: ids.length,
				streak: await readStreak(data.day),
			};
		}),
	);

// How many cards wait today, for the sidebar badge. Never writes.
export const getDigWaiting = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(daySchema, input))
	.handler(({ data }) =>
		guard(async () => {
			const [hand] = await db
				.select()
				.from(digDays)
				.where(eq(digDays.day, data.day));
			if (hand?.bookmarkIds.length) {
				return hand.bookmarkIds.filter((id) => !hand.doneIds.includes(id))
					.length;
			}
			const some = await db
				.select({ id: bookmarks.id })
				.from(bookmarks)
				.where(eligible([]))
				.limit(HAND_SIZE);
			return some.length;
		}),
	);

// One random old save outside today's hand ("Surprise me").
export const getSurprise = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(daySchema, input))
	.handler(({ data }) =>
		guard(async () => {
			const [hand] = await db
				.select()
				.from(digDays)
				.where(eq(digDays.day, data.day));
			const [found] = await pick(1, hand?.bookmarkIds ?? []);
			return found ?? null;
		}),
	);

const decideSchema = daySchema.extend({
	id: z.number().int().positive(),
	action: z.enum(["open", "keep", "letgo"]),
});

export const decideDig = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(decideSchema, input))
	.handler(({ data }) =>
		guard(async () => {
			const now = new Date();
			await db
				.update(bookmarks)
				.set(
					data.action === "open"
						? { lastOpenedAt: now }
						: data.action === "keep"
							? { keptAt: now }
							: { archivedAt: now },
				)
				.where(eq(bookmarks.id, data.id));
			// Only cards of the hand count (a surprise card doesn't), and only once.
			await db
				.update(digDays)
				.set({ doneIds: sql`array_append(${digDays.doneIds}, ${data.id})` })
				.where(
					and(
						eq(digDays.day, data.day),
						sql`${data.id} = any(${digDays.bookmarkIds})`,
						sql`not ${data.id} = any(${digDays.doneIds})`,
					),
				);
			return { id: data.id };
		}),
	);

// Undo / Restore. With `day` (undo right after a swipe) the card also goes back
// into that day's hand.
export const restoreBookmark = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) =>
		parseInput(idSchema.extend({ day: z.iso.date().optional() }), input),
	)
	.handler(({ data }) =>
		guard(async () => {
			await db
				.update(bookmarks)
				.set({ archivedAt: null })
				.where(eq(bookmarks.id, data.id));
			if (data.day) {
				await db
					.update(digDays)
					.set({ doneIds: sql`array_remove(${digDays.doneIds}, ${data.id})` })
					.where(eq(digDays.day, data.day));
			}
			return { id: data.id };
		}),
	);

// The Let go page: newest first. Capped so it stays fast; restoring some brings
// older ones into view.
export const getLetGo = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(() =>
		guard(async () => {
			const [items, [{ total }]] = await Promise.all([
				db
					.select()
					.from(bookmarks)
					.where(isNotNull(bookmarks.archivedAt))
					.orderBy(desc(bookmarks.archivedAt))
					.limit(200),
				db
					.select({ total: sql<number>`count(*)::int` })
					.from(bookmarks)
					.where(isNotNull(bookmarks.archivedAt)),
			]);
			return { items, total };
		}),
	);
