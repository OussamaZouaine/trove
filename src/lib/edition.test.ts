// node --test src/lib/edition.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { composeEdition, nextOpen } from "./edition.ts";

const candidates = {
	lead: { id: 1, seconds: 600 },
	later: [
		{ id: 1, seconds: 600 },
		{ id: 2, seconds: 300 },
		{ id: 3, seconds: 300 },
	],
	fresh: [10, 11, 12, 13].map((id) => ({ id, seconds: 300, followId: 7 })),
	vault: [1, 2, 9],
};

test("fills the time, two per follow, one save even when feeds are busy", () => {
	assert.deepEqual(composeEdition(candidates, 30), [
		"lead:1",
		"later:2",
		"new:10",
		"new:11",
		"later:3",
		"vault:9",
	]);
	assert.deepEqual(composeEdition(candidates, 15), [
		"lead:1",
		"later:2",
		"vault:9",
	]);
});

test("one long thing still makes an edition; done entries stay", () => {
	const long = { fresh: [{ id: 5, seconds: 7200, followId: 1 }], later: [] };
	assert.deepEqual(composeEdition(long, 15), ["new:5"]);
	assert.deepEqual(
		composeEdition(candidates, 15, [{ key: "new:10", seconds: 900 }]),
		["new:10", "vault:1"],
	);
});

test("next open entry wraps and skips finished ones", () => {
	const entries = [
		{ key: "lead:1", done: false },
		{ key: "new:2", done: true },
		{ key: "later:3", done: false },
	];
	assert.equal(nextOpen(entries, "lead:1"), "later:3");
	assert.equal(nextOpen(entries, "later:3"), "lead:1");
	assert.equal(nextOpen([entries[0]], "lead:1"), null);
});
