// YouTube's keyboard shortcuts, turned into the commands its embedded player
// accepts over `postMessage`.

export type PlayerState = {
	time: number;
	duration: number;
	playing: boolean;
	volume: number;
	muted: boolean;
	rate: number;
	captions: boolean;
};

export type PlayerAction = {
	commands: [func: string, ...args: unknown[]][];
	// What the player is expected to be afterwards, so a second press does not
	// wait for it to report back.
	next: Partial<PlayerState>;
};

const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

export function playerKey(
	key: string,
	state: PlayerState,
): PlayerAction | null {
	const seek = (to: number): PlayerAction => {
		const time = clamp(to, state.duration || Number.MAX_SAFE_INTEGER);
		return { commands: [["seekTo", time, true]], next: { time } };
	};
	const volume = (by: number): PlayerAction => {
		const level = clamp(state.volume + by, 100);
		const commands: PlayerAction["commands"] = [["setVolume", level]];
		if (by > 0 && state.muted) commands.push(["unMute"]);
		return {
			commands,
			next: { volume: level, muted: by > 0 ? false : state.muted },
		};
	};
	const speed = (by: number): PlayerAction => {
		const rate = RATES[clamp(RATES.indexOf(state.rate) + by, RATES.length - 1)];
		return { commands: [["setPlaybackRate", rate]], next: { rate } };
	};

	// A digit jumps to that tenth of the video. Nothing to do before the length
	// is known.
	if (/^[0-9]$/.test(key)) {
		return state.duration ? seek((Number(key) / 10) * state.duration) : null;
	}

	switch (key.toLowerCase()) {
		case " ":
		case "k":
			return {
				commands: [[state.playing ? "pauseVideo" : "playVideo"]],
				next: { playing: !state.playing },
			};
		case "j":
			return seek(state.time - 10);
		case "l":
			return seek(state.time + 10);
		case "arrowleft":
			return seek(state.time - 5);
		case "arrowright":
			return seek(state.time + 5);
		case "arrowup":
			return volume(5);
		case "arrowdown":
			return volume(-5);
		case "home":
			return seek(0);
		case "end":
			return state.duration ? seek(state.duration) : null;
		case "m":
			return {
				commands: [[state.muted ? "unMute" : "mute"]],
				next: { muted: !state.muted },
			};
		case "c":
			return {
				commands: [
					[state.captions ? "unloadModule" : "loadModule", "captions"],
				],
				next: { captions: !state.captions },
			};
		case "<":
			return speed(-1);
		case ">":
			return speed(1);
		default:
			return null;
	}
}
