import assert from "node:assert/strict";
import { test } from "node:test";
import { buckets, heatmap, lastDays, totals } from "./admin-stats.ts";

const rows = [
	{ userId: "a", day: "2026-12-24", saves: 3, summaries: 1 },
	{ userId: "a", day: "2026-12-23", saves: 1, summaries: 0 },
	{ userId: "b", day: "2026-12-24", saves: 0, summaries: 2 },
	{ userId: "b", day: "2026-11-20", saves: 5, summaries: 0 },
];

test("days cross month ends, oldest first", () => {
	assert.deepEqual(lastDays("2026-03-01", 2), ["2026-02-28", "2026-03-01"]);
});

test("bars add up per person, weekly bars count a person once", () => {
	const daily = buckets(rows, "2026-12-24", "30d", "saves");
	assert.equal(daily.length, 30);
	assert.deepEqual(daily.at(-1)?.byUser, { a: 3 });
	const weekly = buckets(rows, "2026-12-24", "12w", "people");
	assert.equal(weekly.length, 12);
	assert.deepEqual(weekly.at(-1)?.byUser, { a: 1 });
});

test("totals compare a range with the one before it", () => {
	assert.deepEqual(totals(rows, "2026-12-24", "30d", "saves"), {
		now: 4,
		before: 5,
	});
	assert.equal(totals(rows, "2026-12-24", "30d", "people").now, 1);
});

test("the heatmap ends today, on whole weeks, with shades", () => {
	const cells = heatmap(rows, "2026-12-24");
	// 2026-12-24 is a Thursday.
	assert.equal(cells.length, 25 * 7 + 4);
	assert.equal(cells.at(-1)?.day, "2026-12-24");
	assert.equal(cells.at(-1)?.count, 3);
	assert.equal(cells.find((c) => c.day === "2026-11-20")?.level, 4);
	assert.equal(cells.at(-3)?.level, 0);
});
