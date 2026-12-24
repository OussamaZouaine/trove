// node --test src/lib/duration.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	durationLabel,
	fitsTime,
	readingSeconds,
	resumeAt,
	videoSeconds,
} from "./duration.ts";

test("measures, labels and filters", () => {
	assert.equal(readingSeconds("word ".repeat(440)), 120);
	assert.equal(readingSeconds("  "), null);
	// No spaces between words.
	assert.ok((readingSeconds("我们今天学习编程。".repeat(100)) ?? 0) > 60);
	assert.equal(videoSeconds('x"lengthSeconds":"213",'), 213);
	assert.equal(videoSeconds('"lengthSeconds":"0"'), null);
	assert.equal(durationLabel(20), "1 min");
	assert.equal(durationLabel(7800), "2 h 10 min");
	assert.equal(fitsTime(600, "short"), false);
	assert.equal(fitsTime(600, "medium"), true);
	assert.equal(fitsTime(null, "long"), false);
	assert.equal(fitsTime(null), true);
});

test("resumes only from the middle", () => {
	assert.equal(resumeAt(10, 600), null);
	assert.equal(resumeAt(300.7, 600), 300);
	assert.equal(resumeAt(580, 600), null);
});
