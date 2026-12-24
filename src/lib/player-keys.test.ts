import assert from "node:assert/strict";
import { test } from "node:test";
import { type PlayerState, playerKey } from "./player-keys.ts";

const state: PlayerState = {
	time: 8,
	duration: 200,
	playing: true,
	volume: 98,
	muted: true,
	rate: 1,
	captions: false,
};

test("maps YouTube's keys to player commands", () => {
	assert.deepEqual(playerKey(" ", state)?.commands, [["pauseVideo"]]);
	assert.deepEqual(playerKey("K", state)?.next, { playing: false });
	assert.deepEqual(playerKey("j", state)?.next, { time: 0 });
	assert.deepEqual(playerKey("l", state)?.next, { time: 18 });
	assert.deepEqual(playerKey("5", state)?.next, { time: 100 });
	assert.deepEqual(playerKey("ArrowUp", state)?.commands, [
		["setVolume", 100],
		["unMute"],
	]);
	assert.deepEqual(playerKey(">", state)?.next, { rate: 1.25 });
	assert.deepEqual(playerKey("c", state)?.commands, [
		["loadModule", "captions"],
	]);
	assert.equal(playerKey("Escape", state), null);
	assert.equal(playerKey("5", { ...state, duration: 0 }), null);
});
