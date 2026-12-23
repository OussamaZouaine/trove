import assert from "node:assert/strict";
import { test } from "node:test";
import { readAsk, savedGroup } from "./wall.ts";

const now = new Date("2026-12-23T12:00:00Z");
const group = (day: string) => savedGroup(new Date(`${day}T12:00:00Z`), now);

test("groups by how long ago it was saved", () => {
	assert.equal(group("2026-12-20"), "This week");
	assert.equal(group("2026-12-02"), "Earlier this month");
	assert.equal(group("2026-11-30"), "Last month");
	assert.equal(group("2026-03-10"), "March");
	assert.equal(group("2025-12-10"), "December 2025");
});

test("tells links from searches", () => {
	assert.equal(readAsk("https://example.com/a"), "link");
	assert.equal(readAsk("youtu.be/abc123"), "link");
	assert.equal(readAsk("example.com"), "maybe");
	assert.equal(readAsk("postgres indexes"), "words");
	assert.equal(readAsk("react"), "words");
});
