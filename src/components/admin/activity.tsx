// What the house has been up to: three headline numbers that double as the
// switch for the big chart, then the chart itself. Charts are plain elements,
// no chart library.
import { type KeyboardEvent, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	buckets,
	type DayCount,
	type Metric,
	type Range,
	totals,
} from "#/lib/admin-stats";
import { cn } from "#/lib/utils";
import { cardTitle, longDay, number, seriesColor, shortDay } from "./shared";

const METRICS = {
	saves: { tile: "Saves", title: "Saves", unit: "saves" },
	summaries: {
		tile: "AI summaries",
		title: "AI summaries",
		unit: "summaries",
	},
	people: { tile: "People who saved", title: "People saving", unit: "people" },
} satisfies Record<Metric, unknown>;

const RANGE_LABEL = { "30d": "30 days", "12w": "12 weeks" };

type Person = { id: string; name: string };

export function Activity({
	days,
	today,
	people,
}: {
	days: DayCount[];
	today: string;
	people: Person[];
}) {
	const [metric, setMetric] = useState<Metric>("saves");
	const [range, setRange] = useState<Range>("30d");

	return (
		<div className="flex flex-col gap-4">
			<div className="grid grid-cols-3 gap-2 sm:gap-3">
				{(Object.keys(METRICS) as Metric[]).map((key) => {
					const { now, before } = totals(days, today, range, key);
					const change = now - before;
					return (
						<button
							key={key}
							type="button"
							aria-pressed={metric === key}
							onClick={() => setMetric(key)}
							className="card-surface flex cursor-pointer flex-col text-left outline-none ring-brand transition-shadow focus-visible:ring-3 aria-pressed:ring-2"
						>
							<span className="flex flex-col gap-0.5 p-2 sm:p-3">
								<span className="text-xs text-muted-foreground sm:text-sm">
									{METRICS[key].tile}
								</span>
								<span className="font-display text-3xl font-black tabular-nums">
									{number(now)}
								</span>
								<span
									className={cn(
										"text-xs text-muted-foreground",
										change > 0 && "text-mint",
									)}
								>
									{change === 0
										? "same as before"
										: `${change > 0 ? "▲" : "▼"} ${number(Math.abs(change))} vs before`}
								</span>
							</span>
						</button>
					);
				})}
			</div>

			<section className="card-surface">
				<div className="flex flex-col gap-3 p-3 sm:p-4">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h2 className={cardTitle}>
							{METRICS[metric].title} per {range === "30d" ? "day" : "week"}
						</h2>
						<div className="flex gap-1">
							{(Object.keys(RANGE_LABEL) as Range[]).map((key) => (
								<Button
									key={key}
									type="button"
									variant={range === key ? "default" : "secondary"}
									aria-pressed={range === key}
									onClick={() => setRange(key)}
									className="h-11 px-4"
								>
									{RANGE_LABEL[key]}
								</Button>
							))}
						</div>
					</div>
					<BarChart
						// A new range starts on its latest bar again.
						key={range}
						bars={buckets(days, today, range, metric)}
						unit={METRICS[metric].unit}
						people={people}
					/>
				</div>
			</section>
		</div>
	);
}

type Bar = ReturnType<typeof buckets>[number];

const date = (day: string) => new Date(`${day}T00:00:00Z`);
const spanLabel = (bar: Bar) =>
	bar.from === bar.to
		? longDay.format(date(bar.from))
		: `${shortDay.format(date(bar.from))} – ${longDay.format(date(bar.to))}`;

// One column per day or week, stacked by person. Hovering or focusing a column
// puts its numbers in the line above; arrow keys walk the columns.
function BarChart({
	bars,
	unit,
	people,
}: {
	bars: Bar[];
	unit: string;
	people: Person[];
}) {
	const [picked, setPicked] = useState<number>();
	const active = picked ?? bars.length - 1;
	const tallest = Math.max(1, ...bars.map((bar) => bar.total));
	const parts = (bar: Bar) =>
		people.flatMap((person, index) => {
			const value = bar.byUser[person.id];
			return value ? [{ ...person, value, color: seriesColor(index) }] : [];
		});

	function walk(event: KeyboardEvent<HTMLDivElement>) {
		const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
		if (!step) return;
		event.preventDefault();
		const next = Math.min(bars.length - 1, Math.max(0, active + step));
		setPicked(next);
		(event.currentTarget.children[next] as HTMLElement).focus();
	}

	const bar = bars[active];
	return (
		<div className="flex flex-col gap-3">
			<ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
				{people.map((person, index) => (
					<li key={person.id} className="flex items-center gap-1.5">
						<span
							aria-hidden="true"
							className="size-2.5 rounded-[3px]"
							style={{ background: seriesColor(index) }}
						/>
						{person.name}
					</li>
				))}
			</ul>
			<p className="min-h-10 text-sm sm:min-h-5" aria-live="polite">
				<span className="font-semibold">{spanLabel(bar)}</span>
				<span className="text-muted-foreground">
					{" · "}
					{number(bar.total)} {unit}
					{parts(bar).length > 0 &&
						` · ${parts(bar)
							.map((part) =>
								unit === "people" ? part.name : `${part.name} ${part.value}`,
							)
							.join(", ")}`}
				</span>
			</p>
			{/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for form controls */}
			<div
				role="group"
				aria-label={`Chart, ${bars.length} columns. Use the arrow keys.`}
				onKeyDown={walk}
				onPointerLeave={() => setPicked(undefined)}
				className="flex h-44 items-stretch gap-px border-b sm:gap-0.5"
			>
				{bars.map((column, index) => (
					<button
						key={column.from}
						type="button"
						tabIndex={index === active ? 0 : -1}
						aria-label={`${spanLabel(column)}: ${column.total} ${unit}`}
						onPointerEnter={() => setPicked(index)}
						onFocus={() => setPicked(index)}
						onClick={() => setPicked(index)}
						className={cn(
							"flex min-w-0 flex-1 flex-col-reverse gap-0.5 rounded-t-md outline-none focus-visible:ring-2 focus-visible:ring-ring",
							index === picked && "bg-muted",
						)}
					>
						{parts(column).map((part) => (
							<span
								key={part.id}
								className="w-full rounded-t-[4px] transition-[height] duration-300 motion-reduce:transition-none"
								style={{
									height: `${(part.value / tallest) * 100}%`,
									background: part.color,
								}}
							/>
						))}
					</button>
				))}
			</div>
			<div className="flex justify-between text-xs text-muted-foreground">
				<span>{shortDay.format(date(bars[0].from))}</span>
				<span>tallest: {number(tallest)}</span>
				<span>today</span>
			</div>
			<details className="text-sm">
				<summary className="cursor-pointer py-1 text-muted-foreground">
					Show as a table
				</summary>
				<div className="max-h-60 overflow-auto">
					<table className="w-full text-left tabular-nums">
						<thead>
							<tr>
								<th className="py-1 pr-3 font-semibold">When</th>
								{people.map((person) => (
									<th key={person.id} className="py-1 pr-3 font-semibold">
										{person.name}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{[...bars].reverse().map((row) => (
								<tr key={row.from} className="border-t">
									<td className="py-1 pr-3 whitespace-nowrap">
										{spanLabel(row)}
									</td>
									{people.map((person) => (
										<td key={person.id} className="py-1 pr-3">
											{row.byUser[person.id] ?? 0}
										</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</details>
		</div>
	);
}
