import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { cn } from "cn";
import { Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Following } from "#/components/edition/following";
import { Finished, posterOf, Stage, Ticket } from "#/components/edition/stage";
import { useAction } from "#/hooks/use-action";
import { localDay } from "#/lib/dig";
import { durationLabel } from "#/lib/duration";
import {
	BUDGETS,
	type Budget,
	nextOpen,
	parseKey,
	UNKNOWN_SECONDS,
} from "#/lib/edition";
import { decideDig } from "#/server/dig";
import { openEdition, saveFromFeed, tickEntry } from "#/server/edition";
import type { Entry } from "#/server/edition.server";

// The Daily Edition: a short page made new each day that you can finish.
//
// CONCEPT: selective SSR (`ssr: false`), as on the Dig: the loader needs the
// visitor's local date.
export const Route = createFileRoute("/_app/today")({
	ssr: false,
	loader: () => openEdition({ data: { day: localDay() } }),
	// CONCEPT: `pendingComponent` shows while a slow loader runs (Next.js's
	// `loading.tsx`); reading the followed feeds can take a few seconds.
	pendingComponent: () => (
		<output className="block text-sm text-muted-foreground">
			Putting today's edition together…
		</output>
	),
	component: TodayPage,
});

const pill =
	"inline-flex h-11 items-center rounded-full px-4 text-sm font-semibold transition-colors";

function TodayPage() {
	const edition = Route.useLoaderData();
	const { day, entries, done, total } = edition;
	const { busy, run } = useAction();
	const open = useServerFn(openEdition);
	const tick = useServerFn(tickEntry);
	const save = useServerFn(saveFromFeed);
	const decide = useServerFn(decideDig);
	// The entry held on the stage. Unset, it is the first unfinished one.
	const [picked, setPicked] = useState<string | null>(null);

	const current =
		entries.find((entry) => entry.key === picked) ??
		entries.find((entry) => !entry.done);
	const finished = total > 0 && done >= total;
	const left = entries
		.filter((entry) => !entry.done && entry.section !== "vault")
		.reduce((sum, entry) => sum + (entry.seconds ?? UNKNOWN_SECONDS), 0);
	const at = current ? entries.indexOf(current) : -1;
	// What follows the current one comes first.
	const others = [
		...entries.slice(at + 1),
		...entries.slice(0, Math.max(at, 0)),
	];

	const setDone = (entry: Entry, on: boolean) =>
		run(() => tick({ data: { day, key: entry.key, on } }));
	// Holds the entry while it is being ticked, then moves on.
	const advance = async (entry: Entry, work: () => Promise<boolean>) => {
		setPicked(entry.key);
		if (await work()) setPicked(nextOpen(entries, entry.key));
	};

	const weekday = new Date(`${day}T12:00:00`).toLocaleDateString("en-US", {
		weekday: "long",
	});

	return (
		<div className="flex flex-col gap-5">
			<header className="flex flex-wrap items-end justify-between gap-4">
				<div className="flex flex-col gap-1.5">
					<h1 className="font-display text-3xl font-black tracking-tight sm:text-4xl">
						{weekday}'s edition
					</h1>
					<p className="text-sm text-muted-foreground">
						{left > 0
							? `About ${durationLabel(left)} left`
							: finished
								? "Nothing left"
								: "A quick look left"}
						{total > 0 && ` · ${done} of ${total} done`}
						{edition.streak > 0 &&
							` · ${edition.streak === 1 ? "1 day" : `${edition.streak} days`} in a row`}
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<fieldset className="flex gap-2">
						<legend className="sr-only">How much time do you have?</legend>
						{BUDGETS.map((minutes: Budget) => (
							<button
								key={minutes}
								type="button"
								disabled={busy}
								aria-pressed={edition.minutes === minutes}
								onClick={() => run(() => open({ data: { day, minutes } }))}
								className={cn(
									pill,
									edition.minutes === minutes
										? "bg-foreground text-background"
										: "bg-muted text-muted-foreground hover:text-foreground",
								)}
							>
								{minutes} min
							</button>
						))}
					</fieldset>
					<Following follows={edition.follows} day={day} />
				</div>
			</header>

			{entries.length > 0 && (
				<RunBar entries={entries} current={current} onChoose={setPicked} />
			)}

			{total === 0 && (
				<p className="rounded-[28px] border-2 border-dashed p-10 text-center text-sm text-muted-foreground">
					Nothing for today yet. Follow a channel or a blog, or mark a save
					Watch later.
				</p>
			)}

			{current ? (
				<div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
					<Stage
						entry={current}
						busy={busy}
						hasNext={nextOpen(entries, current.key) !== null}
						onOpen={() => {
							// Held, so the video keeps playing once it is ticked.
							setPicked(current.key);
							if (!current.done && current.section !== "vault") {
								void setDone(current, true);
							}
						}}
						onDone={() => advance(current, () => setDone(current, true))}
						onUndo={() => {
							setPicked(current.key);
							void setDone(current, false);
						}}
						onNext={() => setPicked(nextOpen(entries, current.key))}
						onSave={() =>
							run(async () => {
								await save({ data: { id: parseKey(current.key).id } });
								toast("Saved to your library");
							})
						}
						// The vault card is today's Dig card, so this counts there too.
						onDig={(action) =>
							advance(current, () =>
								run(async () => {
									const id = current.bookmarkId ?? 0;
									await decide({ data: { day, id, action } });
									await tick({ data: { day, key: current.key, on: true } });
								}),
							)
						}
					/>
					{others.length > 0 && (
						<section className="flex min-w-0 flex-col gap-3">
							<h2 className="font-display text-lg font-black">Up next</h2>
							<ul className="flex flex-col gap-2">
								{others.map((entry) => (
									<Ticket
										key={entry.key}
										entry={entry}
										onChoose={() => setPicked(entry.key)}
									/>
								))}
							</ul>
						</section>
					)}
				</div>
			) : (
				finished && <Finished day={day} total={total} streak={edition.streak} />
			)}
		</div>
	);
}

// The edition as one bar: a block per entry, as wide as it is long.
function RunBar({
	entries,
	current,
	onChoose,
}: {
	entries: Entry[];
	current: Entry | undefined;
	onChoose: (key: string) => void;
}) {
	return (
		<ol
			aria-label="Today's run"
			className="flex gap-1.5 overflow-x-auto pb-1.5"
		>
			{entries.map((entry) => {
				// Deciding the vault card takes a moment, not its full length.
				const seconds =
					entry.section === "vault" ? 60 : (entry.seconds ?? UNKNOWN_SECONDS);
				return (
					<li
						key={entry.key}
						className="flex min-w-11 basis-0"
						style={{ flexGrow: Math.max(seconds, 60) }}
					>
						<button
							type="button"
							onClick={() => onChoose(entry.key)}
							aria-current={entry === current ? "step" : undefined}
							aria-label={`${entry.title}${entry.done ? ", done" : ""}`}
							title={entry.title}
							className={cn(
								"flex h-11 w-full items-center justify-center rounded-2xl text-xs font-bold",
								entry.done
									? "bg-foreground text-background"
									: entry === current
										? posterOf(entry)
										: "bg-muted text-muted-foreground hover:text-foreground",
							)}
						>
							{entry.done ? (
								<Check className="size-4" />
							) : entry.section === "vault" ? (
								"1m"
							) : (
								`${Math.max(1, Math.round(seconds / 60))}m`
							)}
						</button>
					</li>
				);
			})}
		</ol>
	);
}
