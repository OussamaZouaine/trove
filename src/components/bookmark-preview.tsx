import {
	CalendarDays,
	Check,
	Clock,
	ExternalLink,
	Folder,
	Globe,
	Loader2,
	Sparkles,
	X,
} from "lucide-react";
import { useState } from "react";
import { BookmarkSticker } from "#/components/stickers";
import { useSummarize } from "#/components/summarize-bookmark-button";
import { Button } from "#/components/ui/button";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetDescription,
	SheetTitle,
} from "#/components/ui/sheet";
import type { bookmarks } from "#/db/schema.server";
import { useBrokenImage } from "#/hooks/use-broken-image";
import { queueLabel, useQueue } from "#/hooks/use-queue";
import { getDomain } from "#/lib/domain";
import { posterFor } from "#/lib/posters";

type Bookmark = typeof bookmarks.$inferSelect;

// Floats off the screen edges and slides in from fully outside them. Every
// class repeats the wrapper's side variant so that it replaces the wrapper's.
const panel =
	"gap-0 overflow-hidden rounded-[28px] duration-400 ease-release data-ending-style:opacity-100 data-starting-style:opacity-100 data-[side=right]:inset-y-2 data-[side=right]:right-2 data-[side=right]:h-auto data-[side=right]:w-[calc(100%-1rem)] data-[side=right]:border data-[side=right]:data-ending-style:translate-x-[calc(100%+1rem)] data-[side=right]:data-starting-style:translate-x-[calc(100%+1rem)] data-[side=right]:sm:inset-y-4 data-[side=right]:sm:right-4 data-[side=right]:sm:max-w-md motion-reduce:transition-none";

const tagTones = [
	"bg-brand-soft -rotate-2",
	"bg-butter-soft rotate-1",
	"bg-mint-soft -rotate-1",
	"bg-danger-soft rotate-2",
];

const chip =
	"inline-flex min-w-0 items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground";

const enter =
	"animate-in fade-in slide-in-from-bottom-3 fill-mode-both duration-500 ease-release motion-reduce:animate-none";

// What a wall tile leaves out: description, summary, tags and collection. One
// sheet for the whole page, holding its own copy of the bookmark, so it stays
// open when the list refreshes underneath it.
export function BookmarkPreview({
	bookmark,
	collectionName,
	onClose,
}: {
	bookmark: Bookmark | null;
	collectionName?: string;
	onClose: () => void;
}) {
	// The last one opened, so the panel is not empty while it slides away.
	const [shown, setShown] = useState({ bookmark, collectionName });
	if (bookmark && bookmark !== shown.bookmark) {
		setShown({ bookmark, collectionName });
	}

	return (
		<Sheet
			open={bookmark !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<SheetContent showCloseButton={false} className={panel}>
				{shown.bookmark && (
					<Body
						key={shown.bookmark.id}
						bookmark={shown.bookmark}
						collectionName={shown.collectionName}
					/>
				)}
			</SheetContent>
		</Sheet>
	);
}

function Body({
	bookmark,
	collectionName,
}: {
	bookmark: Bookmark;
	collectionName?: string;
}) {
	const { allowed, busy, error, summarize } = useSummarize(bookmark.id);
	const [fresh, setFresh] = useState<{
		summary: string | null;
		tags: string[] | null;
	}>();
	const { broken, imageProps } = useBrokenImage();
	const { add, remove, busy: queueing } = useQueue();
	// Its own copy, like the rest of the sheet (see `shown` above).
	const [queued, setQueued] = useState(bookmark.queuedAt !== null);
	const summary = fresh?.summary ?? bookmark.summary;
	const tags = fresh?.tags ?? bookmark.tags ?? [];
	const video = bookmark.kind === "youtube";
	const site = getDomain(bookmark.url);
	// For YouTube the description column holds the channel name.
	const description = video ? null : bookmark.description;
	const saved = bookmark.createdAt.toLocaleDateString("en-GB", {
		day: "numeric",
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	});
	const picture =
		bookmark.image &&
		!broken &&
		!bookmark.image.includes("google.com/s2/favicons")
			? bookmark.image
			: null;
	const title = bookmark.title ?? bookmark.url;

	return (
		<>
			<SheetClose
				render={
					<Button
						type="button"
						variant="secondary"
						size="icon-lg"
						className="absolute top-5 right-5 z-10 rounded-full bg-background text-foreground shadow-md transition-transform hover:rotate-90 motion-reduce:transform-none"
						aria-label="Close"
					/>
				}
			>
				<X aria-hidden="true" />
			</SheetClose>
			<div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-2 pb-5">
				<div className="relative">
					{picture ? (
						<img
							src={picture}
							alt=""
							referrerPolicy="no-referrer"
							className="aspect-video w-full rounded-[22px] bg-muted object-cover"
							{...imageProps}
						/>
					) : (
						<div
							className={`flex min-h-56 flex-col justify-end rounded-[22px] p-5 pr-20 ${posterFor(site)}`}
						>
							<SheetTitle className="font-display text-3xl leading-[1.05] font-black tracking-tight break-words text-inherit">
								{title}
							</SheetTitle>
						</div>
					)}
					<BookmarkSticker className="absolute right-4 -bottom-5 size-16 rotate-12 animate-in spin-in-45 zoom-in-50 duration-500 ease-release motion-reduce:animate-none" />
				</div>
				<div className={`flex flex-col gap-3 px-3 ${enter} delay-75`}>
					{picture && (
						<SheetTitle className="pr-14 font-display text-2xl leading-tight font-black tracking-tight break-words">
							{title}
						</SheetTitle>
					)}
					<SheetDescription
						render={<div />}
						className={`flex flex-wrap gap-1.5 ${picture ? "" : "pr-16"}`}
					>
						{video && bookmark.description && (
							<span className={chip}>{bookmark.description}</span>
						)}
						<span className={chip}>
							<Globe className="size-3.5 shrink-0" aria-hidden="true" />
							<span className="truncate">{site}</span>
						</span>
						{collectionName && (
							<span className={chip}>
								<Folder className="size-3.5 shrink-0" aria-hidden="true" />
								<span className="truncate">{collectionName}</span>
							</span>
						)}
						<span className={chip}>
							<CalendarDays className="size-3.5" aria-hidden="true" />
							{saved}
						</span>
					</SheetDescription>
				</div>
				{summary && (
					<section
						className={`mx-3 flex -rotate-1 flex-col gap-2 rounded-2xl bg-butter-soft p-4 ${enter} delay-150`}
					>
						<h3 className="flex items-center gap-2 font-display text-base font-black">
							<Sparkles className="size-4 text-butter" aria-hidden="true" />
							In short
						</h3>
						<p className="text-sm leading-relaxed">{summary}</p>
					</section>
				)}
				{description && (
					<section className={`flex flex-col gap-1.5 px-3 ${enter} delay-150`}>
						<h3 className="font-display text-base font-black">Description</h3>
						<p className="text-sm leading-relaxed break-words text-muted-foreground">
							{description}
						</p>
					</section>
				)}
				{!summary && !description && (
					<p
						className={`mx-3 rounded-2xl border-2 border-dashed p-4 text-center text-sm text-muted-foreground ${enter} delay-150`}
					>
						Nothing written here yet.
						{allowed && " Summarize to find out what's inside."}
					</p>
				)}
				{tags.length > 0 && (
					<ul className={`flex flex-wrap gap-2 px-3 ${enter} delay-200`}>
						{tags.map((tag, i) => (
							<li
								key={tag}
								className={`rounded-full px-3 py-1.5 text-xs font-bold ${tagTones[i % tagTones.length]}`}
							>
								#{tag}
							</li>
						))}
					</ul>
				)}
			</div>
			<div className="flex flex-col gap-2 border-t p-3">
				{error && (
					<p role="alert" className="text-sm font-medium text-destructive">
						{error}
					</p>
				)}
				<Button
					type="button"
					variant="secondary"
					aria-pressed={queued}
					className="h-11 rounded-full"
					disabled={queueing}
					aria-busy={queueing}
					onClick={async () => {
						const ok = queued
							? await remove(bookmark, false, () => setQueued(true))
							: await add(bookmark);
						if (ok) setQueued(!queued);
					}}
				>
					{queueing ? (
						<Loader2
							className="animate-spin motion-reduce:animate-none"
							aria-hidden="true"
						/>
					) : queued ? (
						<Check aria-hidden="true" />
					) : (
						<Clock aria-hidden="true" />
					)}
					{queued ? "In Later" : queueLabel(bookmark)}
				</Button>
				<div className="flex gap-2">
					<Button
						render={
							// biome-ignore lint/a11y/useAnchorContent: the Button supplies the content.
							<a
								href={bookmark.url}
								target="_blank"
								rel="noopener noreferrer"
							/>
						}
						className="h-12 flex-1 rounded-full text-base font-bold"
					>
						<ExternalLink aria-hidden="true" />
						Open
					</Button>
					{allowed && (
						<Button
							type="button"
							variant="outline"
							disabled={busy}
							aria-busy={busy}
							onClick={async () => setFresh(await summarize())}
							className="h-12 rounded-full px-5"
						>
							{busy ? (
								<Loader2
									className="animate-spin motion-reduce:animate-none"
									aria-hidden="true"
								/>
							) : (
								<Sparkles aria-hidden="true" />
							)}
							{busy ? "Summarizing..." : summary ? "Redo summary" : "Summarize"}
						</Button>
					)}
				</div>
			</div>
		</>
	);
}
