// The admin page's chart maths, kept pure so it can be tested
// (`node --test src/lib/admin-stats.test.ts`). Days are UTC "YYYY-MM-DD".

const DAY_MS = 24 * 60 * 60 * 1000;

// What one person did on one day. Counts only.
export type DayCount = {
	userId: string;
	day: string;
	saves: number;
	summaries: number;
};

export type Metric = "saves" | "summaries" | "people";
export type Range = "30d" | "12w";

const RANGES = {
	"30d": { buckets: 30, size: 1 },
	"12w": { buckets: 12, size: 7 },
};

// The last `count` days, oldest first, ending on `today`.
export function lastDays(today: string, count: number): string[] {
	const end = Date.parse(`${today}T00:00:00Z`);
	return Array.from({ length: count }, (_, i) =>
		new Date(end - (count - 1 - i) * DAY_MS).toISOString().slice(0, 10),
	);
}

// One bar per day or week: how much each person did in it.
export function buckets(
	rows: DayCount[],
	today: string,
	range: Range,
	metric: Metric,
) {
	const { buckets: count, size } = RANGES[range];
	const days = lastDays(today, count * size);
	return Array.from({ length: count }, (_, i) => {
		const span = days.slice(i * size, (i + 1) * size);
		const inSpan = new Set(span);
		const byUser: Record<string, number> = {};
		for (const row of rows) {
			if (!inSpan.has(row.day)) continue;
			// "people" counts who saved something, once per bucket.
			const value = metric === "people" ? Math.min(row.saves, 1) : row[metric];
			if (!value) continue;
			byUser[row.userId] =
				metric === "people" ? 1 : (byUser[row.userId] ?? 0) + value;
		}
		const total = Object.values(byUser).reduce((sum, n) => sum + n, 0);
		return { from: span[0], to: span[span.length - 1], byUser, total };
	});
}

// The headline number for a range, and the one for the range just before it.
export function totals(
	rows: DayCount[],
	today: string,
	range: Range,
	metric: Metric,
) {
	const length = RANGES[range].buckets * RANGES[range].size;
	const days = lastDays(today, length * 2);
	const sum = (span: string[]) => {
		const inSpan = new Set(span);
		const mine = rows.filter((row) => inSpan.has(row.day));
		if (metric === "people") {
			return new Set(mine.filter((r) => r.saves > 0).map((r) => r.userId)).size;
		}
		return mine.reduce((total, row) => total + row[metric], 0);
	};
	return { now: sum(days.slice(length)), before: sum(days.slice(0, length)) };
}

// The heatmap: whole weeks (Monday first) up to today, with a 0-4 shade.
export function heatmap(rows: DayCount[], today: string, weeks = 26) {
	const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
	const days = lastDays(today, (weeks - 1) * 7 + weekday + 1);
	const saved = new Map<string, number>();
	for (const row of rows) {
		saved.set(row.day, (saved.get(row.day) ?? 0) + row.saves);
	}
	const busiest = Math.max(1, ...days.map((day) => saved.get(day) ?? 0));
	return days.map((day) => {
		const count = saved.get(day) ?? 0;
		// Square root, so one big import doesn't turn every other day invisible.
		const level = count ? Math.ceil(Math.sqrt(count / busiest) * 4) : 0;
		return { day, count, level };
	});
}
