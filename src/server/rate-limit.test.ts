// npx tsx --test src/server/rate-limit.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { RateLimitError, takeSlot } from "./rate-limit.server.ts";

test("caps each user and frees the slots after the window", () => {
	for (let i = 0; i < 30; i++) takeSlot("save", "a", 1000);
	assert.throws(() => takeSlot("save", "a", 1000), RateLimitError);
	// Another user, and another action, have their own counts.
	takeSlot("save", "b", 1000);
	takeSlot("import", "a", 1000);
	takeSlot("save", "a", 61_000);
});
