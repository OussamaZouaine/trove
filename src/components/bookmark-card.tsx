import { Check, ImageOff, Play } from "lucide-react";
import { useState } from "react";
import { DeleteBookmarkButton } from "#/components/delete-bookmark-button";
import { MoveToCollection } from "#/components/move-to-collection";
// `import type` is erased at build time. That matters here: the schema file
// pulls in drizzle and must never end up in the browser bundle, but a type
// import costs nothing at runtime.
import type { bookmarks } from "#/db/schema";

// The row type, derived from the table definition so the card can never
// drift from the database columns.
type Bookmark = typeof bookmarks.$inferSelect;

// Shared by every card: hairline border, 16px corners, `overflow-hidden` so the
// image is clipped to the rounded corners.
const cardClass =
	"flex h-full flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground";

// Select-mode state for one item, shared by cards and list rows.
export type Selection = { selected: boolean; onToggle: () => void };

// One card on the board. It picks its layout from `kind`: an embedded player
// for YouTube, a clickable preview for everything else.
export function BookmarkCard({
	bookmark,
	selection,
}: {
	bookmark: Bookmark;
	// Present only while the board is in select mode (see PagedBookmarks).
	selection?: Selection;
}) {
	// Also covers rows saved before metadata existed (kind is null): they get
	// the link layout with their URL as the title.
	const card =
		bookmark.kind === "youtube" && bookmark.embedUrl ? (
			<YoutubeCard bookmark={bookmark} embedUrl={bookmark.embedUrl} />
		) : (
			<LinkCard bookmark={bookmark} />
		);

	// The controls are SIBLINGS of the card, positioned over its top-right
	// corner, not children. A link card is one big <a>, and a <button> inside an
	// <a> is invalid HTML and would also trigger the link when clicked.
	// `relative` makes this wrapper the anchor for the `absolute` pieces.
	return (
		<div className="relative h-full">
			{card}
			{selection ? (
				// Select mode: one transparent button covers the whole card, so a
				// click anywhere toggles it instead of opening the link or starting
				// the video. `aria-pressed` tells screen readers it is a toggle.
				<button
					type="button"
					aria-pressed={selection.selected}
					aria-label={`Select ${bookmark.title ?? bookmark.url}`}
					onClick={selection.onToggle}
					className={`absolute inset-0 z-10 rounded-2xl transition-colors ${
						selection.selected
							? "bg-brand/10 ring-2 ring-brand"
							: "hover:bg-foreground/5"
					}`}
				>
					<span
						className={`absolute top-2 left-2 flex size-6 items-center justify-center rounded-full border-2 ${
							selection.selected
								? "border-brand bg-brand text-white"
								: "border-white bg-black/30"
						}`}
					>
						{selection.selected && (
							<Check className="size-3.5" aria-hidden="true" />
						)}
					</span>
				</button>
			) : (
				<div className="absolute top-2 right-2 flex items-start gap-1">
					<MoveToCollection
						bookmarkId={bookmark.id}
						collectionId={bookmark.collectionId}
					/>
					<DeleteBookmarkButton
						id={bookmark.id}
						title={bookmark.title ?? bookmark.url}
					/>
				</div>
			)}
		</div>
	);
}

// The small pill that tells what a bookmark is. Colors come from the design
// system: butter for videos, amethyst for links (mint is reserved for articles).
// Exported because the list view (bookmark-row.tsx) shows the same pill.
export function KindTag({ kind }: { kind: "video" | "link" }) {
	const styles =
		kind === "video"
			? "bg-butter-soft text-butter"
			: "bg-brand-soft text-brand";
	return (
		<span
			className={`inline-flex h-6 w-fit items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold ${styles}`}
		>
			{/* currentColor makes the dot match the text color of the tag */}
			<span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
			{kind === "video" ? "Video" : "Link"}
		</span>
	);
}

function YoutubeCard({
	bookmark,
	embedUrl,
}: {
	bookmark: Bookmark;
	embedUrl: string;
}) {
	// "Facade" pattern: show the saved thumbnail and only mount the real player
	// once the user clicks. Each YouTube iframe loads a full player (scripts,
	// network, memory), so a board of many videos would defeat the purpose of
	// this app, which is to stop browser tabs from eating RAM.
	const [playing, setPlaying] = useState(false);
	const title = bookmark.title ?? "YouTube video";

	return (
		<article className={cardClass}>
			{/* `aspect-video` is a Tailwind utility for aspect-ratio 16/9: the box
			    keeps its shape at any width without padding hacks. Both branches
			    use it, so the card doesn't jump in size when the player appears. */}
			{playing ? (
				<iframe
					// `autoplay=1` starts the video right away: the click that got us
					// here counts as the user gesture browsers require for autoplay.
					src={`${embedUrl}?autoplay=1`}
					title={title}
					className="aspect-video w-full"
					allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
					allowFullScreen
				/>
			) : (
				<button
					type="button"
					onClick={() => setPlaying(true)}
					aria-label={`Play video: ${title}`}
					className="group relative block aspect-video w-full bg-muted"
				>
					{bookmark.image && (
						<img
							src={bookmark.image}
							alt=""
							className="size-full object-cover"
							loading="lazy"
						/>
					)}
					{/* Dark overlay + play icon. `group-hover` styles this child when
					    the parent button (marked `group`) is hovered. */}
					<span className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/35">
						<span className="flex size-14 items-center justify-center rounded-full bg-white text-brand shadow-md transition-transform group-hover:scale-110">
							<Play
								className="size-5 translate-x-0.5 fill-current"
								aria-hidden="true"
							/>
						</span>
					</span>
				</button>
			)}
			<div className="flex flex-1 flex-col gap-2.5 p-4">
				<KindTag kind="video" />
				<a
					href={bookmark.url}
					target="_blank"
					rel="noopener noreferrer"
					className="line-clamp-2 text-base leading-snug font-semibold tracking-tight hover:text-brand"
				>
					{bookmark.title ?? bookmark.url}
				</a>
				{/* For YouTube the description column holds the channel name. */}
				{bookmark.description && (
					<p className="mt-auto text-xs font-medium text-muted-foreground">
						{bookmark.description} · youtube.com
					</p>
				)}
			</div>
		</article>
	);
}

function LinkCard({ bookmark }: { bookmark: Bookmark }) {
	// Images can fail even when we have a URL (deleted, hotlink-blocked), so
	// we track failures and swap in the placeholder.
	const [imageFailed, setImageFailed] = useState(false);
	const showImage = bookmark.image && !imageFailed;
	// getMetadata falls back to a 128px favicon when a site has no preview image.
	// Stretched over a 16:9 slot it turns into a blurry blob, so we show it at
	// its natural small size, centered on a neutral background instead.
	const isFavicon = bookmark.image?.includes("google.com/s2/favicons");

	return (
		// The whole card is one link, so the entire surface is clickable.
		<a
			href={bookmark.url}
			target="_blank"
			// noopener: the new page can't access `window.opener`.
			// noreferrer: don't tell the target site which page sent the visitor.
			rel="noopener noreferrer"
			className={`${cardClass} transition-colors hover:border-brand/40`}
		>
			{showImage && isFavicon ? (
				<div className="flex aspect-video w-full items-center justify-center bg-muted">
					<img
						src={bookmark.image ?? undefined}
						alt=""
						className="size-12 rounded-lg"
						loading="lazy"
						onError={() => setImageFailed(true)}
					/>
				</div>
			) : showImage ? (
				<img
					src={bookmark.image ?? undefined}
					alt=""
					// Empty alt: the image is decorative, the title below says it all.
					className="aspect-video w-full object-cover"
					loading="lazy"
					// Many sites block hotlinked images based on the Referer header.
					referrerPolicy="no-referrer"
					onError={() => setImageFailed(true)}
				/>
			) : (
				<div className="flex aspect-video w-full items-center justify-center bg-muted text-muted-foreground">
					<ImageOff className="size-8" aria-hidden="true" />
				</div>
			)}
			<div className="flex flex-1 flex-col gap-2.5 p-4">
				<KindTag kind="link" />
				<h2 className="line-clamp-2 text-base leading-snug font-semibold tracking-tight">
					{bookmark.title ?? bookmark.url}
				</h2>
				{bookmark.description && (
					// `line-clamp-2` cuts long text at 2 lines with an ellipsis.
					<p className="line-clamp-2 text-sm text-muted-foreground">
						{bookmark.description}
					</p>
				)}
				{/* `mt-auto` pushes the domain to the bottom, so cards of different
				    heights in the same grid row still align their footers. */}
				<p className="mt-auto truncate text-xs font-medium text-muted-foreground">
					{getDomain(bookmark.url)}
				</p>
			</div>
		</a>
	);
}

// "https://www.example.com/a/b" -> "example.com". Stored URLs were validated
// on the server, but we still guard so a bad row can't crash the whole page.
export function getDomain(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return url;
	}
}
