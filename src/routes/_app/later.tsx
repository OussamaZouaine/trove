import { createFileRoute, Link } from "@tanstack/react-router";
import { cn } from "cn";
import { Check, Play } from "lucide-react";
import { useState } from "react";
import { BookmarkRow } from "#/components/bookmark-row";
import { ComingUp } from "#/components/coming-up";
import { CatchScene, EmptyState } from "#/components/scenes";
import { Button, buttonVariants } from "#/components/ui/button";
import { VideoDialog } from "#/components/video-dialog";
import type { bookmarks } from "#/db/schema.server";
import { useBrokenImage } from "#/hooks/use-broken-image";
import { useQueue } from "#/hooks/use-queue";
import { getDomain } from "#/lib/domain";
import {
	durationLabel,
	fitsTime,
	TIME_FILTERS,
	type TimeFilter,
} from "#/lib/duration";
import { posterFor } from "#/lib/posters";
import { getQueue } from "#/server/queue";
import { getReminders } from "#/server/reminders";

type Bookmark = typeof bookmarks.$inferSelect;

// "What do I watch or read now?": the saves marked for later, newest first.
//
// CONCEPT: the route `loader` fetches before the page renders, on the server
// for a full load (like a server component's fetch in Next.js).
export const Route = createFileRoute("/_app/later")({
	// CONCEPT: search params validation. The time filter lives in the URL
	// (`?time=short`), typed and checked here; anything else means "All".
	validateSearch: (search): { time?: TimeFilter } => ({
		time: TIME_FILTERS.find((filter) => filter.id === search.time)?.id,
	}),
	loader: async () => {
		const [items, reminders] = await Promise.all([getQueue(), getReminders()]);
		return { items, reminders };
	},
	component: LaterPage,
});

// What is left of a half-watched video, or the whole length.
function secondsLeft(item: Bookmark) {
	return item.durationSeconds === null
		? null
		: item.durationSeconds - (item.positionSeconds ?? 0);
}

function LaterPage() {
	const { items, reminders } = Route.useLoaderData();
	const { time } = Route.useSearch();
	const { remove } = useQueue();
	const [busy, setBusy] = useState<number | null>(null);

	// Filtered here, not on the server: a queue is short and already loaded.
	const shown = items.filter((item) => fitsTime(secondsLeft(item), time));
	const started = shown.filter((item) => item.positionSeconds && item.embedUrl);
	const rest = shown.filter((item) => !started.includes(item));
	const total = items.reduce((sum, item) => sum + (secondsLeft(item) ?? 0), 0);

	const done = (item: Bookmark) => (
		<Button
			type="button"
			variant="outline"
			disabled={busy === item.id}
			aria-label={`Done with ${item.title ?? item.url}`}
			className="size-9 shrink-0 rounded-full p-0 sm:h-11 sm:w-auto sm:px-4"
			onClick={async () => {
				setBusy(item.id);
				await remove(item, true);
				setBusy(null);
			}}
		>
			<Check aria-hidden="true" />
			<span className="hidden sm:inline">Done</span>
		</Button>
	);

	return (
		<div className="flex flex-col gap-6">
			<header className="flex flex-col gap-1.5">
				<h1 className="font-display text-3xl font-black tracking-tight">
					Later
				</h1>
				<p className="text-sm text-muted-foreground">
					{items.length === 1 ? "1 save" : `${items.length} saves`} to watch or
					read{total > 0 && ` · about ${durationLabel(total)}`}
				</p>
			</header>

			{reminders.length > 0 && <ComingUp items={reminders} />}
			{items.length === 0 && reminders.length > 0 ? null : items.length ===
				0 ? (
				<EmptyState
					scene={<CatchScene />}
					title="Nothing waiting"
					text="Choose Watch later or Read later in a save's menu and it lands here."
				>
					<Link
						to="/"
						className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5")}
					>
						Go to your library
					</Link>
				</EmptyState>
			) : (
				<>
					<nav aria-label="Filter by time" className="flex flex-wrap gap-2">
						{[{ id: undefined, label: "All" }, ...TIME_FILTERS].map(
							(filter) => (
								<Link
									key={filter.label}
									to="/later"
									search={{ time: filter.id }}
									replace
									aria-current={time === filter.id ? "page" : undefined}
									className={cn(
										"inline-flex h-11 items-center rounded-full px-4 text-sm font-semibold transition-colors",
										time === filter.id
											? "bg-foreground text-background"
											: "bg-muted text-muted-foreground hover:text-foreground",
									)}
								>
									{filter.label}
								</Link>
							),
						)}
					</nav>

					{started.length > 0 && (
						<section className="flex flex-col gap-3">
							<h2 className="font-display text-lg font-black">
								Continue watching
							</h2>
							<ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
								{started.map((item) => (
									<li key={item.id}>
										<Started item={item} action={done(item)} />
									</li>
								))}
							</ul>
						</section>
					)}

					{rest.length > 0 && (
						<section className="flex flex-col gap-3">
							{started.length > 0 && (
								<h2 className="font-display text-lg font-black">Up next</h2>
							)}
							<ul className="card-surface divide-y overflow-hidden">
								{rest.map((item) => (
									<li key={item.id}>
										<BookmarkRow bookmark={item} action={done(item)} />
									</li>
								))}
							</ul>
						</section>
					)}

					{shown.length === 0 && (
						<p className="rounded-2xl border-2 border-dashed p-6 text-center text-sm text-muted-foreground">
							Nothing of that length is waiting.
						</p>
					)}
				</>
			)}
		</div>
	);
}

// A half-watched video: a large thumbnail with how far you got.
function Started({
	item,
	action,
}: {
	item: Bookmark;
	action: React.ReactNode;
}) {
	const title = item.title ?? item.url;
	const { broken, imageProps } = useBrokenImage();
	const left = secondsLeft(item);
	const percent = item.durationSeconds
		? ((item.positionSeconds ?? 0) / item.durationSeconds) * 100
		: 0;

	return (
		<div className="card-surface flex h-full flex-col gap-3 p-3">
			<VideoDialog
				id={item.id}
				startAt={item.positionSeconds}
				embedUrl={item.embedUrl ?? ""}
				url={item.url}
				title={title}
				channel={item.description}
			>
				<button
					type="button"
					aria-label={`Resume video: ${title}`}
					className="card-media group relative block aspect-video w-full overflow-hidden"
				>
					{item.image && !broken ? (
						<img
							src={item.image}
							alt=""
							referrerPolicy="no-referrer"
							className="size-full object-cover"
							{...imageProps}
						/>
					) : (
						<span
							className={`block size-full ${posterFor(getDomain(item.url))}`}
						/>
					)}
					<span className="absolute inset-0 flex items-center justify-center bg-black/20">
						<span className="flex size-12 items-center justify-center rounded-full bg-white text-brand shadow-md transition-transform group-hover:scale-110 motion-reduce:transform-none">
							<Play
								className="size-4 translate-x-px fill-current"
								aria-hidden="true"
							/>
						</span>
					</span>
					<span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/40">
						<span
							className="block h-full bg-brand"
							style={{ width: `${percent}%` }}
						/>
					</span>
				</button>
			</VideoDialog>
			<div className="flex items-center gap-3">
				<div className="flex min-w-0 flex-1 flex-col gap-1">
					<span className="line-clamp-2 text-sm leading-snug font-semibold">
						{title}
					</span>
					{left !== null && (
						<span className="text-xs font-medium text-muted-foreground">
							{durationLabel(left)} left
						</span>
					)}
				</div>
				{action}
			</div>
		</div>
	);
}
