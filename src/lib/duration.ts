// How long a save takes to watch or read, for the Later page. Plain functions,
// shared by the server (measuring) and the browser (labels and filters).

const WORDS_PER_MINUTE = 220;

// `Intl.Segmenter`, not spaces: Chinese, Japanese and Thai don't put any
// between words.
const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });

export function wordCount(text: string): number {
	let words = 0;
	for (const part of segmenter.segment(text)) if (part.isWordLike) words++;
	return words;
}

export function readingSeconds(text: string): number | null {
	const words = wordCount(text);
	return words ? Math.ceil((words / WORDS_PER_MINUTE) * 60) : null;
}

// A YouTube watch page states the length of its video in seconds.
export function videoSeconds(html: string): number | null {
	const seconds = Number(html.match(/"lengthSeconds":"(\d+)"/)?.[1]);
	// 0 is a live stream.
	return seconds > 0 ? seconds : null;
}

export function durationLabel(seconds: number): string {
	const minutes = Math.max(1, Math.round(seconds / 60));
	if (minutes < 60) return `${minutes} min`;
	const rest = minutes % 60;
	return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
}

export const TIME_FILTERS = [
	{ id: "short", label: "Under 10 min", from: 0, to: 600 },
	{ id: "medium", label: "10–30 min", from: 600, to: 1800 },
	{ id: "long", label: "30 min +", from: 1800, to: Infinity },
] as const;

export type TimeFilter = (typeof TIME_FILTERS)[number]["id"];

// Saves of unknown length match no time filter, only "All".
export function fitsTime(seconds: number | null, filter?: TimeFilter): boolean {
	const range = TIME_FILTERS.find((f) => f.id === filter);
	if (!range) return true;
	return seconds !== null && seconds >= range.from && seconds < range.to;
}

// What to remember about where a video was left. Barely started and practically
// finished both mean "start from the beginning".
export function resumeAt(position: number, duration: number): number | null {
	const end = duration - Math.max(15, duration * 0.05);
	return position >= 15 && position < end ? Math.floor(position) : null;
}
