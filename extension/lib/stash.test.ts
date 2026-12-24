import assert from "node:assert/strict";
import { test } from "node:test";
import { runStash, type StashItem } from "./stash.ts";

const item = (n: number, extra: Partial<StashItem> = {}): StashItem => ({
	url: `https://example.com/${n}`,
	tabIds: [n],
	title: `Tab ${n}`,
	collection: "",
	alreadySaved: false,
	...extra,
});

test("closes only tabs that are confirmed saved and unchanged", async () => {
	const closed: number[] = [];
	const created: string[] = [];
	const result = await runStash(
		[
			item(1, { collection: "Dev" }),
			item(2),
			item(3),
			item(4, { alreadySaved: true }),
			item(5),
			item(6, { collection: "Broken" }),
			item(7, { collection: "Dev" }),
		],
		true,
		{
			async collectionId(name) {
				created.push(name);
				if (name === "Broken") throw new Error("no");
				return 1;
			},
			async save(url) {
				if (url.endsWith("/2"))
					return { ok: false, status: 400, error: "bad" };
				if (url.endsWith("/3")) return { ok: false, status: 409, error: "dup" };
				return { ok: true };
			},
			// Tab 5 was navigated somewhere else in the meantime.
			tabUrl: async (id) =>
				id === 5 ? "https://elsewhere.com/" : `https://example.com/${id}`,
			closeTab: async (id) => {
				closed.push(id);
			},
		},
	);

	assert.deepEqual(closed.sort(), [1, 3, 4, 7]);
	assert.deepEqual(created, ["Dev", "Broken"]);
	assert.equal(result.saved, 3);
	assert.equal(result.closed, 4);
	assert.deepEqual(result.failed.map((f) => f.title).sort(), [
		"Tab 2",
		"Tab 6",
	]);
});
