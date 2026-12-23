import { Check, Eye, Play } from "lucide-react";
import type { CSSProperties } from "react";
import { BookmarkActions } from "#/components/bookmark-actions";
import type { Selection } from "#/components/bookmark-card";
import { Button } from "#/components/ui/button";
import { VideoDialog } from "#/components/video-dialog";
import type { bookmarks } from "#/db/schema.server";
import { useBrokenImage } from "#/hooks/use-broken-image";
import { getDomain } from "#/lib/domain";
import { savedGroup } from "#/lib/wall";

type Bookmark = typeof bookmarks.$inferSelect;

// Poster colours are artwork, like the stickers: the same in both themes.
const posters = [
	"bg-poster-blue text-white",
	"bg-poster-butter text-poster-ink",
	"bg-poster-mint text-poster-ink",
	"bg-poster-coral text-poster-ink",
	"bg-poster-lilac text-poster-ink",
];

// The same site always gets the same colour.
function posterFor(seed: string) {
	let hash = 0;
	for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return posters[hash % posters.length];
}

// The home page's grid view: justified rows of pictures under headings that say
// when they were saved. Flex rows (not CSS columns) keep newest-first reading
// order.
export function Wall({
	bookmarks,
	onPreview,
	selectionFor,
}: {
	bookmarks: Bookmark[];
	onPreview: (bookmark: Bookmark) => void;
	// Only while in select mode.
	selectionFor?: (id: number) => Selection;
}) {
	const now = new Date();
	// The list is newest first, so each group is one run of neighbours.
	const groups: { name: string; items: Bookmark[] }[] = [];
	for (const bookmark of bookmarks) {
		const name = savedGroup(bookmark.createdAt, now);
		const last = groups.at(-1);
		if (last?.name === name) last.items.push(bookmark);
		else groups.push({ name, items: [bookmark] });
	}

	return (
		<div className="flex flex-col gap-7">
			{groups.map((group) => (
				<section key={group.name} className="flex flex-col gap-2.5">
					<h2 className="font-display text-xl font-black tracking-tight sm:text-2xl">
						{group.name}
					</h2>
					<ul className="flex flex-wrap gap-2">
						{group.items.map((bookmark) => (
							<WallTile
								key={bookmark.id}
								bookmark={bookmark}
								onPreview={() => onPreview(bookmark)}
								selection={selectionFor?.(bookmark.id)}
							/>
						))}
					</ul>
				</section>
			))}
		</div>
	);
}

const surface =
	"relative flex size-full flex-col overflow-hidden rounded-[18px] p-3.5 text-left transition-transform duration-300 ease-release active:scale-[0.97] active:duration-75 motion-reduce:transform-none";

function WallTile({
	bookmark,
	onPreview,
	selection,
}: {
	bookmark: Bookmark;
	onPreview: () => void;
	selection?: Selection;
}) {
	const { broken, imageProps } = useBrokenImage();
	const title = bookmark.title ?? bookmark.url;
	const site = getDomain(bookmark.url);
	const video = bookmark.kind === "youtube" && bookmark.embedUrl;
	// A favicon stretched over a tile is a blur, so it counts as no picture.
	const picture =
		bookmark.image &&
		!broken &&
		!bookmark.image.includes("google.com/s2/favicons")
			? bookmark.image
			: null;
	// Width over height: videos are wide, posters narrower.
	const ratio = video ? 1.78 : picture ? 1.5 : title.length < 30 ? 1 : 1.25;

	const face = picture ? (
		<>
			<img
				src={picture}
				alt=""
				loading="lazy"
				referrerPolicy="no-referrer"
				className="absolute inset-0 size-full object-cover"
				{...imageProps}
			/>
			<span className="absolute inset-0 bg-linear-to-b from-transparent from-40% to-black/80" />
			<span className="relative mt-auto flex flex-col gap-1 text-white">
				<span className="line-clamp-2 text-sm leading-snug font-semibold">
					{title}
				</span>
				<span className="truncate text-xs opacity-85">{site}</span>
			</span>
		</>
	) : (
		<>
			{/* Room for the buttons above a video's poster title. */}
			<span
				className={`line-clamp-2 sm:line-clamp-3 font-display text-lg leading-[1.1] font-black tracking-tight break-words sm:text-2xl ${video ? "mt-11" : "mt-9"}`}
			>
				{title}
			</span>
			<span className="mt-auto truncate text-xs font-medium opacity-80">
				{site}
			</span>
		</>
	);
	const tone = picture ? "bg-muted" : posterFor(site);

	return (
		<li
			className="wall-tile group/item relative"
			style={{ "--ratio": ratio } as CSSProperties}
		>
			{video ? (
				<VideoDialog
					embedUrl={video}
					url={bookmark.url}
					title={title}
					channel={bookmark.description}
				>
					<button
						type="button"
						aria-label={`Play video: ${title}`}
						className={`${surface} ${tone}`}
					>
						<span className="absolute top-3 left-3 z-[1] flex size-9 items-center justify-center rounded-full bg-white text-poster-blue shadow-md">
							<Play
								className="size-4 translate-x-px fill-current"
								aria-hidden="true"
							/>
						</span>
						{face}
					</button>
				</VideoDialog>
			) : (
				<a
					href={bookmark.url}
					target="_blank"
					rel="noopener noreferrer"
					className={`${surface} ${tone}`}
				>
					{face}
				</a>
			)}
			{/* Siblings of the tile: a button inside a link is invalid HTML. */}
			{selection ? (
				<button
					type="button"
					aria-pressed={selection.selected}
					aria-label={`Select ${title}`}
					onClick={selection.onToggle}
					className={`absolute inset-0 z-10 rounded-[18px] ${
						selection.selected
							? "bg-brand/20 ring-3 ring-brand ring-inset"
							: "hover:bg-foreground/10"
					}`}
				>
					<span
						className={`absolute top-3 right-3 flex size-6 items-center justify-center rounded-full border-2 ${
							selection.selected
								? "border-brand bg-brand text-white dark:text-background"
								: "border-white bg-black/30"
						}`}
					>
						{selection.selected && (
							<Check className="size-3.5" aria-hidden="true" />
						)}
					</span>
				</button>
			) : (
				<div className="absolute top-2.5 right-2.5 flex gap-1.5 opacity-0 transition-opacity group-hover/item:opacity-100 has-focus-visible:opacity-100 has-data-open:opacity-100 pointer-coarse:opacity-100 motion-reduce:transition-none">
					<Button
						type="button"
						variant="secondary"
						size="icon-lg"
						className="bg-background/90 shadow-sm"
						aria-label={`Preview ${title}`}
						title="Preview"
						onClick={onPreview}
					>
						<Eye aria-hidden="true" />
					</Button>
					<BookmarkActions
						bookmark={bookmark}
						className="bg-background/90 shadow-sm"
					/>
				</div>
			)}
		</li>
	);
}
