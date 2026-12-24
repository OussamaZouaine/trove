import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { cn } from "cn";
import { BookmarkPlus, Check, Play, X } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { NewsSticker } from "#/components/stickers";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { VideoDialog } from "#/components/video-dialog";
import { useBrokenImage } from "#/hooks/use-broken-image";
import { localDay, savedAgo } from "#/lib/dig";
import { getDomain } from "#/lib/domain";
import { durationLabel } from "#/lib/duration";
import { BUDGETS, type Budget, parseKey, UNKNOWN_SECONDS } from "#/lib/edition";
import { posterFor } from "#/lib/posters";
import { decideDig } from "#/server/dig";
import {
	followSite,
	openEdition,
	saveFromFeed,
	tickEntry,
	unfollowSite,
} from "#/server/edition";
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

// Runs a server function, then `router.invalidate()` (Next.js:
// `router.refresh()`) so the loader reads the new state.
function useAction() {
	const router = useRouter();
	const [busy, setBusy] = useState(false);
	async function run(work: () => Promise<unknown>) {
		setBusy(true);
		try {
			await work();
			await router.invalidate();
			return true;
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "That didn't work");
			return false;
		} finally {
			setBusy(false);
		}
	}
	return { busy, run };
}

function TodayPage() {
	const edition = Route.useLoaderData();
	const { day, entries, done, total } = edition;
	const { busy, run } = useAction();
	const open = useServerFn(openEdition);
	const tick = useServerFn(tickEntry);
	const save = useServerFn(saveFromFeed);
	const decide = useServerFn(decideDig);

	const finished = total > 0 && done >= total;
	const bySection = (section: Entry["section"]) =>
		entries.filter((entry) => entry.section === section);
	// Without a half-watched video, the first new thing with a picture leads.
	const lead =
		bySection("lead")[0] ??
		bySection("new").find((entry) => entry.image !== null);
	const fresh = bySection("new").filter((entry) => entry !== lead);
	const later = bySection("later");
	const vault = bySection("vault")[0];
	const left = entries
		.filter((entry) => !entry.done && entry.section !== "vault")
		.reduce((sum, entry) => sum + (entry.seconds ?? UNKNOWN_SECONDS), 0);

	const setDone = (entry: Entry, on: boolean) =>
		run(() => tick({ data: { day, key: entry.key, on } }));
	const rowProps = (entry: Entry) => ({
		entry,
		busy,
		onOpen: () => {
			if (!entry.done && entry.section !== "vault") void setDone(entry, true);
		},
		onTick: () => setDone(entry, !entry.done),
		onSave: () =>
			run(async () => {
				await save({ data: { id: parseKey(entry.key).id } });
				toast("Saved to your library");
			}),
	});
	// The vault card is today's Dig card, so this counts there too.
	const dig = (entry: Entry, action: "keep" | "letgo") =>
		run(async () => {
			const id = entry.bookmarkId ?? 0;
			await decide({ data: { day, id, action } });
			await tick({ data: { day, key: entry.key, on: true } });
		});

	const weekday = new Date(`${day}T12:00:00`).toLocaleDateString("en-US", {
		weekday: "long",
	});

	return (
		<div className="flex flex-col gap-6">
			<header className="flex flex-wrap items-end justify-between gap-4">
				<div className="flex flex-col gap-1.5">
					<h1 className="font-display text-3xl font-black tracking-tight">
						{weekday}'s edition
					</h1>
					<p className="text-sm text-muted-foreground">
						{left > 0
							? `About ${durationLabel(left)} left`
							: finished
								? "Nothing left"
								: "A quick look left"}
						{edition.streak > 0 &&
							` · ${edition.streak === 1 ? "1 day" : `${edition.streak} days`} in a row`}
					</p>
				</div>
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
			</header>

			{finished && (
				<output className="flex items-center gap-4 rounded-[28px] bg-brand-soft p-5">
					<NewsSticker className="size-14 shrink-0 -rotate-12" />
					<div>
						<p className="font-display text-xl font-black">That's it.</p>
						<p className="text-sm text-muted-foreground">See you tomorrow.</p>
					</div>
				</output>
			)}

			{total === 0 && (
				<p className="rounded-2xl border-2 border-dashed p-6 text-center text-sm text-muted-foreground">
					Nothing for today yet. Follow a channel or a blog below, or mark a
					save Watch later.
				</p>
			)}

			<div className="grid items-start gap-6 lg:grid-cols-2">
				{lead && <Lead {...rowProps(lead)} />}
				{fresh.length > 0 && (
					<Section title="New for you">
						{fresh.map((entry) => (
							<Row key={entry.key} {...rowProps(entry)} />
						))}
					</Section>
				)}
				{later.length > 0 && (
					<Section title="From your pile">
						{later.map((entry) => (
							<Row key={entry.key} {...rowProps(entry)} />
						))}
					</Section>
				)}
				{vault && (
					<Section title="From the vault">
						<Row {...rowProps(vault)}>
							{!vault.done && (
								<span className="flex gap-2">
									<Button
										type="button"
										variant="outline"
										className="h-11 px-4"
										disabled={busy}
										onClick={() => dig(vault, "keep")}
									>
										Keep
									</Button>
									<Button
										type="button"
										variant="secondary"
										className="h-11 px-4"
										disabled={busy}
										onClick={() => dig(vault, "letgo")}
									>
										Let go
									</Button>
								</span>
							)}
						</Row>
					</Section>
				)}
			</div>

			{total > 0 && (
				<div className="flex items-center gap-3">
					<div className="h-2 grow overflow-hidden rounded-full bg-muted">
						<div
							className="h-full rounded-full bg-brand transition-[width] motion-reduce:transition-none"
							style={{ width: `${(done / total) * 100}%` }}
						/>
					</div>
					<p className="text-sm font-semibold tabular-nums">
						{done} of {total} done
					</p>
				</div>
			)}

			<Following follows={edition.follows} day={day} />
		</div>
	);
}

type RowProps = {
	entry: Entry;
	busy: boolean;
	onOpen: () => void;
	onTick: () => void;
	onSave: () => void;
};

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-3">
			<h2 className="font-display text-lg font-black">{title}</h2>
			<ul className="card-surface divide-y overflow-hidden">{children}</ul>
		</section>
	);
}

// What an entry says under its title.
function details(entry: Entry) {
	const where = entry.source ?? getDomain(entry.url);
	// The vault is about how long it has been waiting.
	if (entry.section === "vault" && entry.savedAt) {
		return `${savedAgo(entry.savedAt)} · ${where}`;
	}
	if (entry.seconds === null) return where;
	const time = durationLabel(entry.seconds);
	return `${time}${entry.embedUrl ? (entry.startAt ? " left" : "") : " read"} · ${where}`;
}

// A video plays here; anything else opens in a new tab.
function Opener({
	entry,
	onOpen,
	className,
	children,
}: {
	entry: Entry;
	onOpen: () => void;
	className: string;
	children: ReactNode;
}) {
	if (entry.embedUrl) {
		return (
			<VideoDialog
				id={entry.bookmarkId ?? undefined}
				startAt={entry.startAt}
				embedUrl={entry.embedUrl}
				url={entry.url}
				title={entry.title}
				channel={entry.source}
			>
				<button type="button" className={className} onClick={onOpen}>
					{children}
				</button>
			</VideoDialog>
		);
	}
	return (
		<a
			href={entry.url}
			target="_blank"
			rel="noopener noreferrer"
			className={className}
			onClick={onOpen}
		>
			{children}
		</a>
	);
}

function Picture({ entry }: { entry: Entry }) {
	const { broken, imageProps } = useBrokenImage();
	// A favicon stretched over a picture frame only goes blurry.
	const usable =
		entry.image && !entry.image.includes("google.com/s2/favicons") && !broken;
	return usable ? (
		<img
			src={entry.image ?? ""}
			alt=""
			loading="lazy"
			referrerPolicy="no-referrer"
			className="size-full object-cover"
			{...imageProps}
		/>
	) : (
		<span className={`block size-full ${posterFor(getDomain(entry.url))}`} />
	);
}

// Tick, and Save for something that is not in the library yet.
function Actions({ entry, busy, onTick, onSave }: RowProps) {
	const label = entry.done ? "Not done" : "Done";
	return (
		<span className="flex shrink-0 gap-2">
			{!entry.saved && (
				<Button
					type="button"
					variant="secondary"
					className="size-11 rounded-full p-0"
					disabled={busy}
					aria-label={`Save ${entry.title}`}
					title="Save to your library"
					onClick={onSave}
				>
					<BookmarkPlus aria-hidden="true" />
				</Button>
			)}
			{/* The vault card is decided with Keep or Let go instead. */}
			{entry.section !== "vault" && (
				<Button
					type="button"
					variant={entry.done ? "default" : "outline"}
					className="size-11 rounded-full p-0"
					disabled={busy}
					aria-pressed={entry.done}
					aria-label={`Done with ${entry.title}`}
					title={label}
					onClick={onTick}
				>
					<Check aria-hidden="true" />
				</Button>
			)}
		</span>
	);
}

function Row(props: RowProps & { children?: ReactNode }) {
	const { entry, onOpen, children } = props;
	return (
		<li className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap">
			<Opener
				entry={entry}
				onOpen={onOpen}
				className={cn(
					"group flex min-w-0 flex-1 basis-56 items-center gap-3 text-left",
					entry.done && "opacity-60",
				)}
			>
				<span className="card-media block aspect-video w-24 shrink-0 overflow-hidden">
					<Picture entry={entry} />
				</span>
				<span className="flex min-w-0 flex-col gap-1">
					<span
						className={cn(
							"line-clamp-2 text-sm leading-snug font-semibold group-hover:text-brand",
							entry.done && "line-through",
						)}
					>
						{entry.title}
					</span>
					<span className="truncate text-xs font-medium text-muted-foreground">
						{details(entry)}
					</span>
				</span>
			</Opener>
			{children}
			<Actions {...props} />
		</li>
	);
}

// The big card at the top.
function Lead(props: RowProps) {
	const { entry, onOpen } = props;
	const watched = entry.startAt ?? 0;
	const length = watched + (entry.seconds ?? 0);
	return (
		<section className="flex flex-col gap-3">
			<h2 className="font-display text-lg font-black">
				{entry.startAt ? "Pick up where you left" : "Lead story"}
			</h2>
			<div className="card-surface flex flex-col gap-3 p-3">
				<Opener
					entry={entry}
					onOpen={onOpen}
					className={cn(
						"card-media group relative block aspect-video w-full overflow-hidden",
						entry.done && "opacity-60",
					)}
				>
					<Picture entry={entry} />
					<span className="sr-only">
						{entry.embedUrl ? "Play" : "Read"} {entry.title}
					</span>
					{entry.embedUrl && (
						<span className="absolute inset-0 flex items-center justify-center bg-black/20">
							<span className="flex size-12 items-center justify-center rounded-full bg-white text-brand shadow-md">
								<Play
									className="size-4 translate-x-px fill-current"
									aria-hidden="true"
								/>
							</span>
						</span>
					)}
					{entry.startAt !== null && length > 0 && (
						<span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/40">
							<span
								className="block h-full bg-brand"
								style={{ width: `${(watched / length) * 100}%` }}
							/>
						</span>
					)}
				</Opener>
				<div className="flex items-center gap-3">
					<div className="flex min-w-0 flex-1 flex-col gap-1">
						<span className="line-clamp-2 leading-snug font-semibold">
							{entry.title}
						</span>
						<span className="truncate text-xs font-medium text-muted-foreground">
							{details(entry)}
						</span>
					</div>
					<Actions {...props} />
				</div>
			</div>
		</section>
	);
}

function Following({
	follows,
	day,
}: {
	follows: Awaited<ReturnType<typeof openEdition>>["follows"];
	day: string;
}) {
	const { busy, run } = useAction();
	const follow = useServerFn(followSite);
	const unfollow = useServerFn(unfollowSite);
	const open = useServerFn(openEdition);
	const [address, setAddress] = useState("");

	async function submit(event: FormEvent) {
		event.preventDefault();
		const ok = await run(async () => {
			const added = await follow({ data: { address } });
			// Picks again, so what it published shows up today.
			await open({ data: { day, redo: true } });
			toast(`Following ${added.title}`);
		});
		if (ok) setAddress("");
	}

	return (
		<section className="card-surface flex flex-col gap-4 p-4 sm:p-5">
			<div>
				<h2 className="font-display text-lg font-black">
					{follows.length ? `Following (${follows.length})` : "Follow someone"}
				</h2>
				<p className="text-sm text-muted-foreground">
					Paste a YouTube channel, a Substack or a blog. Their new posts show up
					in your edition.
				</p>
			</div>
			<form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
				<Input
					aria-label="Address to follow"
					placeholder="youtube.com/@name or name.substack.com"
					value={address}
					onChange={(event) => setAddress(event.target.value)}
					required
					maxLength={2000}
					className="h-11 rounded-full px-4"
				/>
				<Button type="submit" className="h-11 px-5 font-bold" disabled={busy}>
					{busy ? "Looking…" : "Follow"}
				</Button>
			</form>
			{follows.length > 0 && (
				<ul className="flex flex-wrap gap-2">
					{follows.map((item) => (
						<li
							key={item.id}
							className="flex items-center gap-1 rounded-full bg-muted pl-4 text-sm font-semibold"
						>
							<a
								href={item.siteUrl ?? undefined}
								target="_blank"
								rel="noopener noreferrer"
								className="max-w-48 truncate hover:text-brand"
							>
								{item.title}
							</a>
							{item.failed && (
								<span className="text-xs text-muted-foreground">
									(couldn't load)
								</span>
							)}
							<Button
								type="button"
								variant="ghost"
								className="size-11 rounded-full p-0"
								disabled={busy}
								aria-label={`Unfollow ${item.title}`}
								onClick={() => run(() => unfollow({ data: { id: item.id } }))}
							>
								<X aria-hidden="true" />
							</Button>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
