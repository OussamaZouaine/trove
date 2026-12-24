// Two accounts, A and B: nothing B does may show or change anything of A's.
// Run with `pnpm test:isolation` against a THROWAWAY database that has the
// schema pushed (never the real one: see the guard below).
//
// A new query function in a `*.server.ts` file needs a line here.
import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { db } from "#/db/index.server";
import {
	bookmarks,
	digDays,
	feedItems,
	follows,
	user,
} from "#/db/schema.server";
import {
	authenticateToken,
	createToken,
	listTokens,
	revokeToken,
} from "./api-tokens.server";
import {
	bookmarkStats,
	listBookmarks,
	listTags,
	quickSearch,
	removeAllBookmarks,
	removeBookmark,
	saveBookmark,
	undoRemoveBookmark,
} from "./bookmarks.server";
import {
	findCollection,
	insertCollection,
	listCollectionNames,
	listCollections,
	moveBookmarks,
	removeCollection,
	updateCollectionName,
} from "./collections.server";
import {
	countWaiting,
	dealHand,
	decideCard,
	listLetGo,
	pickSurprise,
	unarchive,
} from "./dig.server";
import { getEdition, saveFeedItem, setEntryDone } from "./edition.server";
import { enrichForUser, enrichStats } from "./enrich.server";
import { buildExport } from "./export.server";
import { listFollows, removeFollow } from "./feeds.server";
import { importBookmarksFile, previewBookmarksFile } from "./import.server";
import { countQueue, listQueue, savePosition, setQueued } from "./queue.server";
import {
	listReminders,
	removeSubscription,
	saveSubscription,
	sendDueReminders,
	setReminder,
} from "./reminders.server";
import { planStash } from "./stash.server";

const { port } = new URL(process.env.DATABASE_URL ?? "postgres://x:1");
assert.equal(port, "5433", "point DATABASE_URL at the throwaway db on 5433");

const run = Date.now().toString(36);
const A = `test-a-${run}`;
const B = `test-b-${run}`;
const DAY = "2026-01-15";
// A name that doesn't resolve: saving never leaves the machine.
const URL_A = `https://a-${run}.invalid/page`;
const NOPE = /no longer exists/;

await db
	.insert(user)
	.values([A, B].map((id) => ({ id, name: id, email: `${id}@test.invalid` })));
after(async () => {
	// Cascades to everything the two users own.
	await db.delete(user).where(inArray(user.id, [A, B]));
	await db.$client.end();
});

const collectionA = await insertCollection(A, "articles");
const saved = await saveBookmark(A, URL_A, collectionA.id);
await db
	.update(bookmarks)
	.set({ tags: ["secret"], summary: "secret summary", title: "secret" })
	.where(eq(bookmarks.id, saved.id));
const tokenA = await createToken(A, "A's laptop");

const rowA = async () => {
	const [row] = await db
		.select()
		.from(bookmarks)
		.where(eq(bookmarks.id, saved.id));
	return row;
};

test("selecting a tag keeps the tag order and only changes counts", async () => {
	const C = `test-c-${run}`;
	await db.insert(user).values({ id: C, name: C, email: `${C}@test.invalid` });
	await db.insert(bookmarks).values(
		[["a", "b"], ["a"], ["c"]].map((tags, i) => ({
			userId: C,
			url: `${URL_A}/${i}`,
			title: "t",
			tags,
		})),
	);
	assert.deepEqual(await listTags(C, { tags: ["c"] }), [
		{ tag: "a", count: 0 },
		{ tag: "b", count: 0 },
		{ tag: "c", count: 1 },
	]);
	await db.delete(user).where(eq(user.id, C));
});

test("B reads nothing of A's", async () => {
	assert.equal((await listBookmarks(B, {})).total, 0);
	assert.equal(
		(await listBookmarks(B, { collectionId: collectionA.id })).items.length +
			(await listTags(B, { collectionId: collectionA.id })).length +
			(await bookmarkStats(B, { collectionId: collectionA.id })).library,
		0,
	);
	assert.equal((await quickSearch(B, "secret")).length, 0);
	assert.deepEqual(await listTags(B, {}), []);
	assert.equal((await bookmarkStats(B, {})).library, 0);
	assert.deepEqual(await listCollections(B), []);
	assert.deepEqual(await listCollectionNames(B), []);
	const plan = await planStash(B, [{ url: URL_A, title: "secret" }]);
	assert.equal(plan.tabs[0].saved, false);
	// Nor may A's filing suggest anything to B.
	assert.equal(plan.tabs[0].collection, null);
	assert.deepEqual(plan.collections, []);
	assert.equal(await findCollection(B, collectionA.id), null);
	assert.equal((await buildExport(B)).count, 0);
	assert.deepEqual(await listTokens(B), []);
	const stats = await enrichStats(B);
	assert.equal(stats.pending + stats.done + stats.failed, 0);
	assert.equal(await countWaiting(B, DAY), 0);
	assert.equal(await pickSurprise(B, DAY), null);
	assert.equal((await dealHand(B, DAY)).total, 0);
});

test("B cannot change A's rows", async () => {
	const before = await rowA();

	await removeBookmark(B, saved.id);
	assert.equal(await removeAllBookmarks(B), 0);
	await decideCard(B, DAY, saved.id, "letgo");
	await removeCollection(B, collectionA.id);
	await assert.rejects(updateCollectionName(B, collectionA.id, "x"), NOPE);
	assert.equal(await moveBookmarks(B, [saved.id], null), 0);
	await assert.rejects(enrichForUser(B, saved.id), NOPE);

	assert.deepEqual(await rowA(), before);
	assert.equal((await findCollection(A, collectionA.id))?.name, "articles");
});

test("B cannot use A's collection", async () => {
	const url = `https://b-${run}.invalid/`;
	await assert.rejects(saveBookmark(B, url, collectionA.id), NOPE);
	const own = await saveBookmark(B, url);
	await assert.rejects(moveBookmarks(B, [own.id], collectionA.id), NOPE);
});

test("pasting a saved link into a collection moves it, only when asked", async () => {
	const url = `https://move-${run}.invalid/`;
	const row = await saveBookmark(B, url);
	const folder = await insertCollection(B, "move target");
	await assert.rejects(saveBookmark(B, url, folder.id), /already saved/);
	const moved = await saveBookmark(B, url, folder.id, { moveExisting: true });
	assert.deepEqual(
		[moved.id, moved.collectionId, moved.moved],
		[row.id, folder.id, true],
	);
	await assert.rejects(
		saveBookmark(B, url, folder.id, { moveExisting: true }),
		/already in this collection/,
	);
});

test("the same URL, collection name and day are separate", async () => {
	const own = await saveBookmark(B, URL_A);
	assert.notEqual(own.id, saved.id);
	const collectionB = await insertCollection(B, "articles");
	assert.notEqual(collectionB.id, collectionA.id);

	const handA = await dealHand(A, DAY);
	const handB = await dealHand(B, DAY);
	assert.deepEqual(
		handA.cards.map((card) => card.id),
		[saved.id],
	);
	assert.ok(handB.cards.every((card) => card.userId === B));
	const days = await db
		.select()
		.from(digDays)
		.where(inArray(digDays.userId, [A, B]));
	assert.equal(days.length, 2);
});

test("import and export stay inside one account", async () => {
	const html = `<DL><DT><H3>articles</H3><DL><DT><A HREF="${URL_A}">mine</A></DL></DL>`;
	const C = `test-c-${run}`;
	await db.insert(user).values({ id: C, name: C, email: `${C}@test.invalid` });
	try {
		const preview = await previewBookmarksFile(C, html);
		assert.equal(preview.fresh, 1);
		assert.equal(preview.folders[0].exists, false);
		const result = await importBookmarksFile(C, {
			html,
			useFolders: true,
			excludedFolders: [],
		});
		assert.equal(result.imported, 1);
		const [mine] = (await listBookmarks(C, {})).items;
		const [folder] = await listCollectionNames(C);
		assert.equal(mine.collectionId, folder.id);
		assert.notEqual(folder.id, collectionA.id);
		assert.equal((await buildExport(C)).count, 1);
		assert.equal((await rowA()).title, "secret");
	} finally {
		await db.delete(user).where(eq(user.id, C));
	}
});

test("let go and undo belong to their owner", async () => {
	await decideCard(A, DAY, saved.id, "letgo");
	assert.equal((await listLetGo(B)).total, 0);
	await unarchive(B, saved.id, DAY);
	assert.ok((await rowA()).archivedAt);
	// Saving the same URL must not revive A's archived row for B.
	await removeAllBookmarks(B);
	await saveBookmark(B, URL_A);
	assert.ok((await rowA()).archivedAt);
	await unarchive(A, saved.id);
	assert.equal((await rowA()).archivedAt, null);

	await removeBookmark(A, saved.id);
	await assert.rejects(undoRemoveBookmark(B, saved.id), /too late/);
	await undoRemoveBookmark(A, saved.id);
	assert.equal((await rowA()).userId, A);
});

test("the Later queue belongs to its owner", async () => {
	await assert.rejects(setQueued(B, saved.id, true), NOPE);
	assert.equal((await rowA()).queuedAt, null);

	await setQueued(A, saved.id, true);
	assert.equal(await countQueue(A), 1);
	assert.equal(await countQueue(B), 0);
	assert.deepEqual(await listQueue(B), []);
	await assert.rejects(setQueued(B, saved.id, false), NOPE);
	assert.equal((await listQueue(A))[0].id, saved.id);

	await savePosition(B, saved.id, 30, 100);
	assert.equal((await rowA()).positionSeconds, null);
	await savePosition(A, saved.id, 30, 100);
	assert.equal((await rowA()).positionSeconds, 30);

	// Let-go saves leave the queue without losing their place in it.
	await decideCard(A, DAY, saved.id, "letgo");
	assert.equal(await countQueue(A), 0);
	await unarchive(A, saved.id);
	await setQueued(A, saved.id, false);
	assert.equal(await countQueue(A), 0);
});

test("tokens act as their owner only", async () => {
	const request = new Request("http://test.invalid", {
		headers: { authorization: `Bearer ${tokenA.token}` },
	});
	assert.equal((await authenticateToken(request))?.userId, A);
	await revokeToken(B, tokenA.id);
	assert.equal((await authenticateToken(request))?.userId, A);
});

// The rest is not about two accounts; it lives here to share the setup.
const addUser = async (name: string) => {
	const id = `test-${name}-${run}`;
	await db.insert(user).values({ id, name: id, email: `${id}@test.invalid` });
	return id;
};
const dropUser = (id: string) => db.delete(user).where(eq(user.id, id));

test("a second delete gets the full undo window", async () => {
	const id = await addUser("undo");
	mock.timers.enable({ apis: ["setTimeout"] });
	try {
		const row = await saveBookmark(id, URL_A);
		await removeBookmark(id, row.id);
		await undoRemoveBookmark(id, row.id);
		mock.timers.tick(4 * 60_000);
		await removeBookmark(id, row.id);
		// Past the first delete's deadline, inside the second's.
		mock.timers.tick(2 * 60_000);
		await undoRemoveBookmark(id, row.id);
	} finally {
		mock.timers.reset();
		await dropUser(id);
	}
});

test("let-go links: left out of export, taken back by import", async () => {
	const id = await addUser("letgo");
	try {
		const row = await saveBookmark(id, URL_A);
		await decideCard(id, DAY, row.id, "letgo");
		assert.equal((await buildExport(id)).count, 0);
		const html = `<DL><DT><H3>back</H3><DL><DT><A HREF="${URL_A}">x</A></DL></DL>`;
		assert.equal((await previewBookmarksFile(id, html)).fresh, 1);
		const data = { html, useFolders: true, excludedFolders: [] };
		assert.equal((await importBookmarksFile(id, data)).imported, 1);
		const [back] = (await listBookmarks(id, {})).items;
		assert.equal(back.id, row.id);
		assert.ok(back.collectionId);
		assert.equal((await importBookmarksFile(id, data)).imported, 0);
	} finally {
		await dropUser(id);
	}
});

test("the Dig badge skips deleted cards", async () => {
	const id = await addUser("badge");
	try {
		const first = await saveBookmark(id, URL_A);
		await saveBookmark(id, `${URL_A}-2`);
		assert.equal((await dealHand(id, DAY)).total, 2);
		await removeBookmark(id, first.id);
		assert.equal(await countWaiting(id, DAY), 1);
		// A new save fills the empty slot.
		await saveBookmark(id, `${URL_A}-3`);
		assert.equal(await countWaiting(id, DAY), 2);
		assert.equal((await dealHand(id, DAY)).cards.length, 2);
	} finally {
		await dropUser(id);
	}
});

test("reminders and devices belong to their owner", async () => {
	const past = new Date(Date.now() - 1000);
	await assert.rejects(setReminder(B, saved.id, past), NOPE);
	await setReminder(A, saved.id, past);
	assert.deepEqual(await listReminders(B), []);

	const device = {
		endpoint: `https://x.invalid/${run}`,
		p256dh: "k",
		auth: "a",
	};
	await saveSubscription(A, device);
	await removeSubscription(B, device.endpoint);
	await saveSubscription(B, {
		...device,
		endpoint: `https://y.invalid/${run}`,
	});

	const sent: string[] = [];
	const send = async (to: { endpoint: string }) => {
		sent.push(to.endpoint);
	};
	// A send that fails keeps the reminder for the next round.
	await sendDueReminders(new Date(), async () => {
		throw new Error("offline");
	});
	assert.equal((await listReminders(A)).length, 1);
	await sendDueReminders(new Date(), send);
	assert.deepEqual(sent, [device.endpoint]);
	assert.deepEqual(await listReminders(A), []);
});

test("follows and editions belong to their owner", async () => {
	const owner = await addUser("feed");
	const other = await addUser("peek");
	try {
		// Just fetched, so opening the edition doesn't go to the network.
		const [follow] = await db
			.insert(follows)
			.values({
				userId: owner,
				url: "https://feed.invalid/rss",
				title: "secret blog",
				fetchedAt: new Date(),
			})
			.returning();
		const [item] = await db
			.insert(feedItems)
			.values({
				userId: owner,
				followId: follow.id,
				url: `https://c-${run}.invalid/post`,
				title: "secret post",
				publishedAt: new Date(),
			})
			.returning();
		const key = `new:${item.id}`;
		assert.equal((await getEdition(owner, DAY)).entries[0].key, key);

		const theirs = await getEdition(other, DAY);
		assert.deepEqual([theirs.entries, theirs.follows], [[], []]);
		await assert.rejects(setEntryDone(other, DAY, key, true));
		await assert.rejects(saveFeedItem(other, item.id), /no longer/);
		await removeFollow(other, follow.id);
		assert.equal((await listFollows(owner)).length, 1);

		await setEntryDone(owner, DAY, key, true);
		const after = await getEdition(owner, DAY);
		assert.deepEqual([after.done, after.total, after.streak], [1, 1, 1]);
		await removeFollow(owner, follow.id);
		assert.equal((await getEdition(owner, DAY)).done, 1);
	} finally {
		await dropUser(owner);
		await dropUser(other);
	}
});
