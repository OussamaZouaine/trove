// The Daily Edition's queries, scoped to one owner. `edition.ts` wraps these.
import {
	and,
	desc,
	eq,
	gt,
	inArray,
	isNotNull,
	isNull,
	sql,
} from "drizzle-orm";
import { db } from "#/db/index.server";
import {
	bookmarks,
	digDays,
	editionDays,
	feedItems,
	follows,
} from "#/db/schema.server";
import { countStreak, previousDay } from "#/lib/dig";
import {
	composeEdition,
	DEFAULT_BUDGET,
	parseKey,
	type Section,
} from "#/lib/edition";
import { saveBookmark } from "./bookmarks.server";
import { dealHand } from "./dig.server";
import { UserError } from "./errors";
import { listFollows, refreshFeeds } from "./feeds.server";
import { listQueue } from "./queue.server";
import { normalizeUrl } from "./url";

// A pile save ticked in an edition is not offered again for this many days.
const REST_DAYS = 7;

export type Entry = {
	key: string;
	section: Section;
	done: boolean;
	title: string;
	url: string;
	image: string | null;
	// Time it takes (what is left, for a half-watched video); null = unknown.
	seconds: number | null;
	embedUrl: string | null;
	// Set for saves: the player resumes and remembers its place.
	bookmarkId: number | null;
	startAt: number | null;
	// Channel, blog or site.
	source: string | null;
	saved: boolean;
	// When it was saved; null for something from a feed.
	savedAt: Date | null;
};

const ownDay = (userId: string, day: string) =>
	and(eq(editionDays.userId, userId), eq(editionDays.day, day));

async function readDay(userId: string, day: string) {
	const [row] = await db.select().from(editionDays).where(ownDay(userId, day));
	return row;
}

async function ownBookmarks(userId: string, ids: number[]) {
	if (ids.length === 0) return [];
	return db
		.select()
		.from(bookmarks)
		.where(and(eq(bookmarks.userId, userId), inArray(bookmarks.id, ids)));
}

// Feed items by id, each with the name of what published it.
async function ownItems(userId: string, ids: number[]) {
	if (ids.length === 0) return [];
	return db
		.select({ item: feedItems, source: follows.title })
		.from(feedItems)
		.innerJoin(follows, eq(follows.id, feedItems.followId))
		.where(and(eq(feedItems.userId, userId), inArray(feedItems.id, ids)));
}

// Which of these links are already in the library.
async function savedUrls(userId: string, urls: string[]) {
	if (urls.length === 0) return new Set<string>();
	const rows = await db
		.select({ url: bookmarks.url })
		.from(bookmarks)
		.where(
			and(
				eq(bookmarks.userId, userId),
				isNull(bookmarks.archivedAt),
				inArray(bookmarks.url, urls),
			),
		);
	return new Set(rows.map((row) => row.url));
}

function videoEmbed(url: string) {
	const parsed = new URL(url);
	const id = parsed.hostname.endsWith("youtube.com")
		? parsed.searchParams.get("v")
		: null;
	return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
}

const secondsLeft = (row: {
	durationSeconds: number | null;
	positionSeconds: number | null;
}) =>
	row.durationSeconds === null
		? null
		: Math.max(0, row.durationSeconds - (row.positionSeconds ?? 0));

// The entries behind a list of keys, in that order. One that no longer exists
// (deleted, unfollowed, or let go before being ticked) is left out.
async function hydrate(userId: string, keys: string[], done: Set<string>) {
	const idsOf = (fromFeed: boolean) =>
		keys
			.map(parseKey)
			.filter((key) => (key.section === "new") === fromFeed)
			.map((key) => key.id);
	const [saves, items] = await Promise.all([
		ownBookmarks(userId, idsOf(false)),
		ownItems(userId, idsOf(true)),
	]);
	const inLibrary = await savedUrls(
		userId,
		items.map(({ item }) => normalizeUrl(item.url)),
	);

	return keys.flatMap((key): Entry[] => {
		const { section, id } = parseKey(key);
		const base = { key, section, done: done.has(key) };
		if (section === "new") {
			const found = items.find(({ item }) => item.id === id);
			if (!found) return [];
			const { item, source } = found;
			return [
				{
					...base,
					title: item.title,
					url: item.url,
					image: item.image,
					seconds: item.durationSeconds,
					embedUrl: videoEmbed(item.url),
					bookmarkId: null,
					startAt: null,
					source,
					saved: inLibrary.has(normalizeUrl(item.url)),
					savedAt: null,
				},
			];
		}
		const row = saves.find((save) => save.id === id);
		if (!row || (row.archivedAt && !base.done)) return [];
		return [
			{
				...base,
				title: row.title ?? row.url,
				url: row.url,
				image: row.image,
				seconds: secondsLeft(row),
				embedUrl: row.embedUrl,
				bookmarkId: row.id,
				startAt: row.positionSeconds,
				// A video's description holds its channel.
				source: row.kind === "youtube" ? row.description : null,
				saved: true,
				savedAt: row.createdAt,
			},
		];
	});
}

// Pile saves ticked in the last week, so they don't come back at once.
async function restingSaves(userId: string, day: string) {
	let since = day;
	for (let i = 0; i < REST_DAYS; i++) since = previousDay(since);
	const rows = await db
		.select({ done: editionDays.done })
		.from(editionDays)
		.where(and(eq(editionDays.userId, userId), gt(editionDays.day, since)));
	return new Set(
		rows
			.flatMap((row) => row.done)
			.map(parseKey)
			.filter((key) => key.section === "lead" || key.section === "later")
			.map((key) => key.id),
	);
}

async function compose(
	userId: string,
	day: string,
	minutes: number,
	done: Entry[],
) {
	const [leads, queue, fresh, hand, resting] = await Promise.all([
		db
			.select()
			.from(bookmarks)
			.where(
				and(
					eq(bookmarks.userId, userId),
					isNull(bookmarks.archivedAt),
					isNotNull(bookmarks.positionSeconds),
					isNotNull(bookmarks.embedUrl),
				),
			)
			.orderBy(desc(bookmarks.createdAt))
			.limit(20),
		listQueue(userId),
		db
			.select()
			.from(feedItems)
			.where(and(eq(feedItems.userId, userId), isNull(feedItems.doneAt)))
			.orderBy(desc(feedItems.publishedAt), desc(feedItems.id))
			.limit(100),
		dealHand(userId, day),
		restingSaves(userId, day),
	]);
	const save = (row: (typeof queue)[number]) => ({
		id: row.id,
		seconds: secondsLeft(row),
	});
	const lead = leads.find((row) => !resting.has(row.id));
	return composeEdition(
		{
			lead: lead && save(lead),
			later: queue.filter((row) => !resting.has(row.id)).map(save),
			fresh: fresh.map((row) => ({
				id: row.id,
				seconds: row.durationSeconds,
				followId: row.followId,
			})),
			vault: hand.cards[0]?.id,
		},
		minutes,
		done,
	);
}

async function readStreak(userId: string, today: string) {
	const rows = await db
		.select({ day: editionDays.day })
		.from(editionDays)
		.where(
			and(
				eq(editionDays.userId, userId),
				sql`cardinality(${editionDays.entries}) > 0 and ${editionDays.done} @> ${editionDays.entries}`,
			),
		)
		.orderBy(desc(editionDays.day))
		.limit(1000);
	return countStreak(
		rows.map((row) => row.day),
		today,
	);
}

// Today's edition. It is composed on the first visit and then stays put, except
// that asking for another length, or `redo` (after following someone), picks
// the unticked part again.
export async function getEdition(
	userId: string,
	day: string,
	{ minutes, redo = false }: { minutes?: number; redo?: boolean } = {},
) {
	await refreshFeeds(userId);
	let row = await readDay(userId, day);
	if (!row) {
		// The last length chosen carries over.
		const [last] = await db
			.select({ minutes: editionDays.minutes })
			.from(editionDays)
			.where(eq(editionDays.userId, userId))
			.orderBy(desc(editionDays.day))
			.limit(1);
		await db
			.insert(editionDays)
			.values({
				userId,
				day,
				minutes: minutes ?? last?.minutes ?? DEFAULT_BUDGET,
				entries: [],
			})
			.onConflictDoNothing();
		row = await readDay(userId, day);
	}

	const done = new Set(row.done);
	const length = minutes ?? row.minutes;
	// The vault card may have been decided on the Dig page.
	const [hand] = await db
		.select({ done: digDays.doneIds })
		.from(digDays)
		.where(and(eq(digDays.userId, userId), eq(digDays.day, day)));
	for (const key of row.entries) {
		const { section, id } = parseKey(key);
		if (section === "vault" && hand?.done.includes(id)) done.add(key);
	}

	let entries = await hydrate(userId, row.entries, done);
	if (redo || length !== row.minutes || entries.length === 0) {
		const keys = await compose(
			userId,
			day,
			length,
			entries.filter((entry) => entry.done),
		);
		entries = await hydrate(userId, keys, done);
	}

	// Ticked entries stay counted even if they are gone by now.
	const shown = new Set(entries.map((entry) => entry.key));
	const keys = [
		...entries.map((entry) => entry.key),
		...[...done].filter((key) => !shown.has(key)),
	];
	await db
		.update(editionDays)
		.set({ entries: keys, done: [...done], minutes: length })
		.where(ownDay(userId, day));

	return {
		day,
		minutes: length,
		entries,
		done: done.size,
		total: keys.length,
		streak: await readStreak(userId, day),
		follows: await listFollows(userId),
	};
}

export async function setEntryDone(
	userId: string,
	day: string,
	key: string,
	on: boolean,
) {
	const row = await readDay(userId, day);
	if (!row?.entries.includes(key)) {
		throw new UserError("That is not in today's edition");
	}
	// In SQL, so two ticks at once don't overwrite each other.
	await db
		.update(editionDays)
		.set({
			done: on
				? sql`array_append(array_remove(${editionDays.done}, ${key}), ${key})`
				: sql`array_remove(${editionDays.done}, ${key})`,
		})
		.where(ownDay(userId, day));
	const { section, id } = parseKey(key);
	if (section === "new") {
		await db
			.update(feedItems)
			.set({ doneAt: on ? new Date() : null })
			.where(and(eq(feedItems.id, id), eq(feedItems.userId, userId)));
	}
}

// Puts something from a feed into the library.
export async function saveFeedItem(userId: string, id: number) {
	const [found] = await ownItems(userId, [id]);
	if (!found) throw new UserError("That is no longer in your feeds");
	await saveBookmark(userId, normalizeUrl(found.item.url));
}
