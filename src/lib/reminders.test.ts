// node --test src/lib/reminders.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { isPushEndpoint, reminderPresets } from "./reminders.ts";

test("only real push services are accepted", () => {
	assert.ok(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc"));
	assert.ok(isPushEndpoint("https://updates.push.services.mozilla.com/w/a"));
	assert.ok(isPushEndpoint("https://web.push.apple.com/abc"));
	for (const bad of [
		"http://fcm.googleapis.com/x",
		"https://fcm.googleapis.com:8443/x",
		"https://evil.com/x",
		"https://evilpush.apple.com/x",
		"https://fcm.googleapis.com.evil.com/x",
		"https://127.0.0.1/x",
		"not a url",
	]) {
		assert.equal(isPushEndpoint(bad), false, bad);
	}
});

test("presets are always in the future", () => {
	// A Saturday evening: no "tonight", and the weekend is next week's.
	const now = new Date(2026, 11, 26, 21, 0);
	const presets = reminderPresets(now);
	assert.deepEqual(
		presets.map((preset) => preset.label),
		["Tomorrow morning", "This weekend"],
	);
	assert.ok(presets.every((preset) => preset.at > now));
	assert.equal(presets[1].at.getDate(), 2);
	assert.equal(reminderPresets(new Date(2026, 11, 24, 8)).length, 3);
});
