// The row under the big chart: today's AI spending (with the default
// allowance), what happens to saves, and six months of days.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CircleCheck, CircleDashed, TriangleAlert } from "lucide-react";
import { type DayCount, heatmap } from "#/lib/admin-stats";
import { getGeminiKeyStatus, setDefaultAiLimit } from "#/server/access";
import {
	AllowanceStepper,
	cardTitle,
	ErrorText,
	longDay,
	number,
	useAction,
} from "./shared";

const KEY_STATUS = {
	ok: { text: "Key works", tone: "bg-mint-soft text-mint" },
	rejected: {
		text: "Google rejects the key",
		tone: "bg-danger-soft text-destructive",
	},
	missing: { text: "No key set", tone: "bg-butter-soft text-butter" },
	unreachable: {
		text: "Couldn't reach Google",
		tone: "bg-butter-soft text-butter",
	},
};

function KeyBadge() {
	const check = useServerFn(getGeminiKeyStatus);
	// CONCEPT: `useQuery` asks after the page is drawn and caches the answer, so
	// a slow Google never holds up the loader.
	const { data } = useQuery({
		queryKey: ["gemini-key"],
		queryFn: () => check(),
		staleTime: 60_000,
	});
	const status = data ? KEY_STATUS[data] : null;
	const Icon = !data
		? CircleDashed
		: data === "ok"
			? CircleCheck
			: TriangleAlert;
	return (
		<output
			className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${status?.tone ?? "bg-muted text-muted-foreground"}`}
		>
			<Icon aria-hidden="true" className="size-3.5" />
			{status?.text ?? "Checking the key"}
		</output>
	);
}

const CELLS = 20;

export function AiFuel({
	used,
	capacity,
	defaultLimit,
}: {
	used: number;
	capacity: number;
	defaultLimit: number;
}) {
	const save = useServerFn(setDefaultAiLimit);
	const { error, run } = useAction();
	// Any use lights at least one cell.
	const lit = used ? Math.max(1, Math.round((used / capacity) * CELLS)) : 0;

	return (
		<section className="card-surface">
			<div className="flex h-full flex-col gap-3 p-3 sm:p-4">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h2 className={cardTitle}>AI fuel today</h2>
					<KeyBadge />
				</div>
				<p>
					<span className="font-display text-3xl font-black tabular-nums">
						{number(used)}
					</span>{" "}
					<span className="text-sm text-muted-foreground">
						{capacity
							? `of ${number(capacity)} friend summaries used`
							: "used. No friend can spend any right now."}
					</span>
				</p>
				<div aria-hidden="true" className="flex gap-0.5">
					{Array.from({ length: CELLS }, (_, i) => (
						<span
							// biome-ignore lint/suspicious/noArrayIndexKey: fixed row of cells
							key={i}
							className={`h-4 flex-1 rounded-sm ${i < lit ? "bg-brand" : "bg-muted"}`}
						/>
					))}
				</div>
				<div className="mt-auto flex flex-wrap items-center justify-between gap-2">
					<div>
						<p className="text-sm font-semibold">Daily allowance</p>
						<p className="text-xs text-muted-foreground">
							For friends without their own
						</p>
					</div>
					<AllowanceStepper
						value={defaultLimit}
						label="the default daily allowance"
						onSave={(limit) => run(() => save({ data: { limit } }))}
					/>
				</div>
				<ErrorText>{error}</ErrorText>
			</div>
		</section>
	);
}

type Part = { label: string; value: number; color: string };

// One bar cut into parts, with the numbers written under it.
function Split({ title, parts }: { title: string; parts: Part[] }) {
	return (
		<div className="flex flex-col gap-2">
			<p className="text-sm text-muted-foreground">{title}</p>
			<div
				aria-hidden="true"
				className="flex h-4 gap-0.5 overflow-hidden rounded-full bg-muted"
			>
				{parts.map(
					(part) =>
						part.value > 0 && (
							<span
								key={part.label}
								style={{ flex: part.value, background: part.color }}
							/>
						),
				)}
			</div>
			<ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
				{parts.map((part) => (
					<li key={part.label} className="flex items-center gap-1.5">
						<span
							aria-hidden="true"
							className="size-2.5 rounded-[3px]"
							style={{ background: part.color }}
						/>
						<span className="text-muted-foreground">{part.label}</span>
						<span className="font-semibold tabular-nums">
							{number(part.value)}
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}

export function SaveMix({
	mix,
}: {
	mix: Record<
		"videos" | "links" | "kept" | "queued" | "letGo" | "rest",
		number
	>;
}) {
	return (
		<section className="card-surface">
			<div className="flex flex-col gap-4 p-3 sm:p-4">
				<h2 className={cardTitle}>Where saves end up</h2>
				<Split
					title="What gets saved"
					parts={[
						{ label: "Videos", value: mix.videos, color: "var(--series-3)" },
						{ label: "Links", value: mix.links, color: "var(--series-1)" },
					]}
				/>
				<Split
					title="What happens next"
					parts={[
						{ label: "Kept", value: mix.kept, color: "var(--series-2)" },
						{ label: "Queued", value: mix.queued, color: "var(--series-1)" },
						{ label: "Let go", value: mix.letGo, color: "var(--series-3)" },
						{ label: "Not sorted yet", value: mix.rest, color: "var(--input)" },
					]}
				/>
			</div>
		</section>
	);
}

const SHADES = [
	"var(--muted)",
	...[30, 50, 75, 100].map(
		(part) => `color-mix(in oklab, var(--brand) ${part}%, var(--muted))`,
	),
];

export function Heatmap({ days, today }: { days: DayCount[]; today: string }) {
	const cells = heatmap(days, today);
	const busiest = cells.reduce((a, b) => (b.count > a.count ? b : a));
	const active = cells.filter((cell) => cell.count).length;
	const when = (day: string) => longDay.format(new Date(`${day}T00:00:00Z`));

	return (
		<section className="card-surface">
			<div className="flex h-full flex-col gap-3 p-3 sm:p-4">
				<h2 className={cardTitle}>The last 6 months</h2>
				<div>
					<div
						role="img"
						aria-label={`Something was saved on ${active} days in the last 6 months. The busiest was ${when(busiest.day)} with ${busiest.count}.`}
						className="grid w-full max-w-md auto-cols-fr grid-flow-col grid-rows-7 gap-[3px]"
					>
						{cells.map((cell) => (
							<span
								key={cell.day}
								title={`${when(cell.day)}: ${cell.count} saved`}
								className="aspect-square rounded-[3px]"
								style={{ background: SHADES[cell.level] }}
							/>
						))}
					</div>
				</div>
				<p className="mt-auto text-xs text-muted-foreground">
					Saved something on {active} {active === 1 ? "day" : "days"}.
					{busiest.count > 0 &&
						` Busiest: ${when(busiest.day)}, ${number(busiest.count)} saves.`}
				</p>
			</div>
		</section>
	);
}
