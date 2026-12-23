import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPages, olderThan } from "./pages.ts";

const rows = (...ids: number[]) => ids.map((id) => ({ id }));

test("reloads as many pages as were shown", async () => {
	const load = async (cursor: number) => ({
		items: rows(cursor - 1, cursor - 2),
		nextCursor: cursor > 4 ? cursor - 2 : null,
	});
	assert.deepEqual(await loadPages(9, 2, load), {
		items: rows(8, 7, 6, 5),
		nextCursor: 5,
	});
	assert.deepEqual(await loadPages(5, 3, load), {
		items: rows(4, 3, 2, 1),
		nextCursor: null,
	});
});

test("never shows a row twice", () => {
	const first = { items: rows(9, 8, 6), nextCursor: 6 };
	assert.deepEqual(olderThan(rows(6, 5), first), rows(5));
	assert.deepEqual(olderThan(rows(6, 5), { ...first, nextCursor: null }), []);
});
