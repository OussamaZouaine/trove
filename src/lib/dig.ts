// Date helpers for the Daily Dig. Pure and shared by the server and the browser,
// so they live in `lib/` and can be tested without a database.

export type DigAction = "open" | "keep" | "letgo";

// "YYYY-MM-DD" in the machine's OWN timezone. `toISOString()` would give the
// UTC date, which flips to "tomorrow" in the evening for half the world.
export function localDay(date = new Date()): string {
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${date.getFullYear()}-${month}-${day}`;
}

// Calendar arithmetic in UTC, where every day is exactly 24h (no DST).
export function previousDay(day: string): string {
	const date = new Date(`${day}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() - 1);
	return date.toISOString().slice(0, 10);
}

// Finished days in a row, ending today. Today not being done YET must not read
// as a broken streak, so the count may also start from yesterday.
export function countStreak(finished: string[], today: string): number {
	const days = new Set(finished);
	let day = days.has(today) ? today : previousDay(today);
	let streak = 0;
	while (days.has(day)) {
		streak += 1;
		day = previousDay(day);
	}
	return streak;
}

export function savedAgo(savedAt: Date, now = new Date()): string {
	const days = Math.floor((now.getTime() - savedAt.getTime()) / 86_400_000);
	if (days < 1) return "Saved today";
	if (days === 1) return "Saved yesterday";
	return `Saved ${days.toLocaleString("en-US")} days ago`;
}
