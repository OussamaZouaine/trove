import { ImageOff, Play } from "lucide-react";
import { useState } from "react";
import { DeleteBookmarkButton } from "#/components/delete-bookmark-button";
// `import type` is erased at build time. That matters here: the schema file
// pulls in drizzle and must never end up in the browser bundle, but a type
// import costs nothing at runtime.
import type { bookmarks } from "#/db/schema";

// The row type, derived from the table definition so the card can never
// drift from the database columns.
type Bookmark = typeof bookmarks.$inferSelect;

// One card on the board. It picks its layout from `kind`: an embedded player
// for YouTube, a clickable preview for everything else.
export function BookmarkCard({ bookmark }: { bookmark: Bookmark }) {
	// Also covers rows saved before metadata existed (kind is null): they get
	// the link layout with their URL as the title.
	const card =
		bookmark.kind === "youtube" && bookmark.embedUrl ? (
			<YoutubeCard bookmark={bookmark} embedUrl={bookmark.embedUrl} />
		) : (
			<LinkCard bookmark={bookmark} />
		);

	// The delete control is a SIBLING of the card, positioned over its top-right
	// corner, not a child. A link card is one big <a>, and a <button> inside an
	// <a> is invalid HTML and would also trigger the link when clicked.
	// `relative` makes this wrapper the anchor for the `absolute` button.
	return (
		<div className="relative">
			{card}
			<div className="absolute top-2 right-2">
				<DeleteBookmarkButton id={bookmark.id} />
			</div>
		</div>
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
		<article className="overflow-hidden rounded-xl border bg-card text-card-foreground">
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
					<span className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/40">
						<span className="flex size-14 items-center justify-center rounded-full bg-white/90 text-black shadow-md transition-transform group-hover:scale-110">
							<Play
								className="size-6 translate-x-0.5 fill-current"
								aria-hidden="true"
							/>
						</span>
					</span>
				</button>
			)}
			<div className="p-4">
				<a
					href={bookmark.url}
					target="_blank"
					rel="noopener noreferrer"
					className="line-clamp-2 font-medium hover:underline"
				>
					{bookmark.title ?? bookmark.url}
				</a>
				{/* For YouTube the description column holds the channel name. */}
				{bookmark.description && (
					<p className="mt-1 text-sm text-muted-foreground">
						{bookmark.description}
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

	return (
		// The whole card is one link, so the entire surface is clickable.
		<a
			href={bookmark.url}
			target="_blank"
			// noopener: the new page can't access `window.opener`.
			// noreferrer: don't tell the target site which page sent the visitor.
			rel="noopener noreferrer"
			className="block overflow-hidden rounded-xl border bg-card text-card-foreground transition-colors hover:bg-accent/50"
		>
			{showImage ? (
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
			<div className="p-4">
				<h2 className="line-clamp-2 font-medium">
					{bookmark.title ?? bookmark.url}
				</h2>
				{bookmark.description && (
					// `line-clamp-2` cuts long text at 2 lines with an ellipsis.
					<p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
						{bookmark.description}
					</p>
				)}
				<p className="mt-2 truncate text-xs text-muted-foreground">
					{getDomain(bookmark.url)}
				</p>
			</div>
		</a>
	);
}

// "https://www.example.com/a/b" -> "example.com". Stored URLs were validated
// on the server, but we still guard so a bad row can't crash the whole page.
function getDomain(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return url;
	}
}
