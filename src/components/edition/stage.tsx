// The Daily Edition's one-thing-at-a-time view: the stage, the small tickets
// waiting beside it, and the ending.
import { cn } from "cn";
import { ArrowUpRight, BookmarkPlus, Check, Play } from "lucide-react";
import type { ReactNode } from "react";
import { NewsSticker } from "#/components/stickers";
import { Button } from "#/components/ui/button";
import { VideoDialog } from "#/components/video-dialog";
import { useBrokenImage } from "#/hooks/use-broken-image";
import { savedAgo } from "#/lib/dig";
import { getDomain } from "#/lib/domain";
import { durationLabel } from "#/lib/duration";
import { posterFor } from "#/lib/posters";
import type { Entry } from "#/server/edition.server";

export const posterOf = (entry: Entry) => posterFor(getDomain(entry.url));

const kickers: Record<Entry["section"], string> = {
	lead: "Pick up where you left",
	new: "New today",
	later: "From your pile",
	vault: "From the vault",
};

// What an entry says about its length and origin.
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

// The entry's picture, or nothing so the poster colour behind it shows.
function Picture({ entry }: { entry: Entry }) {
	const { broken, imageProps } = useBrokenImage();
	// A favicon stretched over a picture frame only goes blurry.
	const usable =
		entry.image && !entry.image.includes("google.com/s2/favicons") && !broken;
	return usable ? (
		<img
			src={entry.image ?? ""}
			alt=""
			referrerPolicy="no-referrer"
			className="absolute inset-0 size-full object-cover"
			{...imageProps}
		/>
	) : null;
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

// The buttons sit on a poster colour, which is the same in both themes, so they
// use fixed ink and white rather than theme tokens.
const big = "h-13 rounded-full px-6 text-base font-bold";
const ink = cn(big, "flex-1 bg-poster-ink text-white hover:bg-poster-ink/85");
const paper = cn(big, "bg-white text-poster-ink hover:bg-white/85");

export function Stage({
	entry,
	busy,
	hasNext,
	onOpen,
	onDone,
	onUndo,
	onNext,
	onSave,
	onDig,
}: {
	entry: Entry;
	busy: boolean;
	// Whether anything else is still waiting.
	hasNext: boolean;
	onOpen: () => void;
	onDone: () => void;
	onUndo: () => void;
	onNext: () => void;
	onSave: () => void;
	onDig: (action: "keep" | "letgo") => void;
}) {
	const watched = entry.startAt ?? 0;
	const length = watched + (entry.seconds ?? 0);
	const vault = entry.section === "vault";
	return (
		<section
			aria-label="Now"
			className={cn(
				"flex min-w-0 flex-col gap-4 rounded-[28px] p-4 sm:p-5",
				posterOf(entry),
			)}
		>
			<Opener
				// A new element per entry: a dialog or a broken picture must not
				// carry over to the next one.
				key={entry.key}
				entry={entry}
				onOpen={onOpen}
				className="group relative flex aspect-video w-full animate-in items-center justify-center overflow-hidden rounded-[18px] bg-poster-ink fade-in zoom-in-95 duration-300 ease-release motion-reduce:animate-none"
			>
				<span
					aria-hidden="true"
					className={cn(
						"absolute -bottom-1/3 -left-10 aspect-square w-3/5 rounded-full opacity-60",
						posterOf(entry),
					)}
				/>
				<span
					aria-hidden="true"
					className="absolute -top-12 -right-8 aspect-square w-2/5 rounded-full bg-poster-butter opacity-30"
				/>
				<Picture entry={entry} />
				<span className="relative flex size-18 items-center justify-center rounded-full bg-white text-poster-ink shadow-lg transition-transform group-hover:scale-110 motion-reduce:transition-none">
					{entry.embedUrl ? (
						<Play className="size-6 translate-x-0.5 fill-current" />
					) : (
						<ArrowUpRight className="size-7" />
					)}
				</span>
				<span className="sr-only">
					{entry.embedUrl ? "Play" : "Read"} {entry.title}
				</span>
				{entry.startAt !== null && length > 0 && (
					<span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/50">
						<span
							className="block h-full bg-white"
							style={{ width: `${(watched / length) * 100}%` }}
						/>
					</span>
				)}
			</Opener>
			<div aria-live="polite" className="flex flex-1 flex-col gap-2">
				<p className="text-sm font-bold">
					{entry.done ? "Done" : kickers[entry.section]} · {details(entry)}
				</p>
				<h2 className="line-clamp-3 font-display text-2xl leading-tight font-black tracking-tight text-balance break-words sm:text-3xl">
					{entry.title}
				</h2>
			</div>
			<div className="flex flex-wrap gap-2">
				{entry.done ? (
					<>
						<Button type="button" className={ink} onClick={onNext}>
							{hasNext ? "Next" : "Finish"}
						</Button>
						{!vault && (
							<Button
								type="button"
								className={paper}
								disabled={busy}
								onClick={onUndo}
							>
								Not done
							</Button>
						)}
					</>
				) : (
					<>
						{/* The vault card is today's Dig card: it is decided, not ticked. */}
						{vault ? (
							<>
								<Button
									type="button"
									className={ink}
									disabled={busy}
									onClick={() => onDig("keep")}
								>
									Keep
								</Button>
								<Button
									type="button"
									className={paper}
									disabled={busy}
									onClick={() => onDig("letgo")}
								>
									Let go
								</Button>
							</>
						) : (
							<Button
								type="button"
								className={ink}
								disabled={busy}
								onClick={onDone}
							>
								<Check aria-hidden="true" />
								{hasNext ? "Done, next" : "Done"}
							</Button>
						)}
						{hasNext && (
							<Button type="button" className={paper} onClick={onNext}>
								Later
							</Button>
						)}
					</>
				)}
				{!entry.saved && (
					<Button
						type="button"
						className={cn(paper, "w-13 px-0")}
						disabled={busy}
						aria-label={`Save ${entry.title}`}
						title="Save to your library"
						onClick={onSave}
					>
						<BookmarkPlus aria-hidden="true" />
					</Button>
				)}
			</div>
		</section>
	);
}

// A waiting (or finished) entry; choosing it puts it on the stage.
export function Ticket({
	entry,
	onChoose,
}: {
	entry: Entry;
	onChoose: () => void;
}) {
	return (
		<li>
			<button
				type="button"
				onClick={onChoose}
				className={cn(
					"group card-surface flex w-full items-center gap-3 p-2 pr-3 text-left",
					entry.done && "opacity-60",
				)}
			>
				<span
					className={cn(
						"relative flex aspect-square w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl",
						posterOf(entry),
					)}
				>
					<Picture entry={entry} />
					{entry.done && (
						<span className="relative flex size-7 items-center justify-center rounded-full bg-poster-ink text-white">
							<Check className="size-4" />
						</span>
					)}
				</span>
				<span className="flex min-w-0 flex-col gap-0.5">
					<span
						className={cn(
							"line-clamp-2 text-sm leading-snug font-semibold group-hover:text-brand",
							entry.done && "line-through",
						)}
					>
						{entry.title}
					</span>
					<span className="truncate text-xs font-medium text-muted-foreground">
						{entry.done && <span className="sr-only">Done · </span>}
						{details(entry)}
					</span>
				</span>
			</button>
		</li>
	);
}

// The end of the edition, with the last seven days as a row.
export function Finished({
	day,
	total,
	streak,
}: {
	day: string;
	total: number;
	streak: number;
}) {
	const week = [6, 5, 4, 3, 2, 1, 0].map((ago) => {
		const date = new Date(`${day}T12:00:00`);
		date.setDate(date.getDate() - ago);
		return {
			ago,
			letter: date.toLocaleDateString("en-US", { weekday: "narrow" }),
			// The streak ends today, so it covers the latest `streak` days.
			hit: ago < streak,
		};
	});
	return (
		<output className="flex animate-in flex-col items-center gap-4 rounded-[28px] bg-brand-soft px-5 py-12 text-center fade-in zoom-in-95 duration-500 ease-release motion-reduce:animate-none">
			<NewsSticker className="size-24 -rotate-12 animate-in spin-in-45 zoom-in-50 duration-700 ease-release motion-reduce:animate-none" />
			<span className="font-display text-5xl font-black tracking-tight">
				That's it.
			</span>
			<span className="text-muted-foreground">
				{total === 1 ? "1 thing" : `${total} things`} done. See you tomorrow.
			</span>
			<span aria-hidden="true" className="flex gap-2">
				{week.map(({ ago, letter, hit }) => (
					<span
						key={ago}
						className={cn(
							"flex size-9 items-center justify-center rounded-full text-xs font-bold",
							hit
								? "bg-poster-butter text-poster-ink"
								: "bg-card text-muted-foreground",
						)}
					>
						{letter}
					</span>
				))}
			</span>
			{streak > 0 && (
				<span className="text-sm font-semibold">
					{streak === 1 ? "1 day" : `${streak} days`} in a row
				</span>
			)}
		</output>
	);
}
