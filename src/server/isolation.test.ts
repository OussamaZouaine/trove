// Two accounts, A and B: nothing B does may show or change anything of A's.
// Run with `pnpm test:isolation` against a THROWAWAY database that has the
// schema pushed (never the real one: see the guard below).
//
// A new query function in a `*.server.ts` file needs a line here.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks, digDays, user } from "#/db/schema.server";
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
import { enrichForUser, enrichStats } from "./enrich.server";
import { buildExport } from "./export.server";
import { importBookmarksFile, previewBookmarksFile } from "./import.server";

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

test("B reads nothing of A's", async () => {
	assert.equal((await listBookmarks(B, {})).total, 0);
	assert.equal(
		(await listBookmarks(B, { collectionId: collectionA.id })).items.length,
		0,
	);
	assert.equal((await quickSearch(B, "secret")).length, 0);
	assert.deepEqual(await listTags(B, {}), []);
	assert.equal((await bookmarkStats(B, {})).library, 0);
	assert.deepEqual(await listCollections(B), []);
	assert.deepEqual(await listCollectionNames(B), []);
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

test("tokens act as their owner only", async () => {
	const request = new Request("http://test.invalid", {
		headers: { authorization: `Bearer ${tokenA.token}` },
	});
	assert.equal((await authenticateToken(request))?.userId, A);
	await revokeToken(B, tokenA.id);
	assert.equal((await authenticateToken(request))?.userId, A);
});
