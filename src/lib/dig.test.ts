// Run with: node --test src/lib/dig.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { countStreak, previousDay, savedAgo } from "./dig.ts";

test("previousDay crosses months and years", () => {
	assert.equal(previousDay("2027-01-01"), "2026-12-31");
	assert.equal(previousDay("2026-03-01"), "2026-02-28");
});

test("streak survives an unfinished today and stops at a gap", () => {
	const done = ["2026-12-20", "2026-12-21", "2026-12-22"];
	assert.equal(countStreak(done, "2026-12-23"), 3);
	assert.equal(countStreak([...done, "2026-12-23"], "2026-12-23"), 4);
	assert.equal(countStreak(done, "2026-12-24"), 0);
	assert.equal(countStreak(["2026-12-20", "2026-12-22"], "2026-12-22"), 1);
});

test("savedAgo", () => {
	const now = new Date("2026-12-23T12:00:00Z");
	assert.equal(savedAgo(now, now), "Saved today");
	assert.equal(
		savedAgo(new Date("2025-11-06T12:00:00Z"), now),
		"Saved 412 days ago",
	);
});
