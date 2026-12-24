import { Check, Folder, Play } from "lucide-react";
import type { ReactNode } from "react";
import { BookmarkActions } from "#/components/bookmark-actions";
import {
	imageOutline,
	KindTag,
	type Selection,
} from "#/components/bookmark-card";
import { coverTint } from "#/components/stickers";
import { VideoDialog } from "#/components/video-dialog";
import type { bookmarks } from "#/db/schema.server";
import { useBrokenImage } from "#/hooks/use-broken-image";
import { getDomain } from "#/lib/domain";
import { durationLabel } from "#/lib/duration";

type Bookmark = typeof bookmarks.$inferSelect;

// One bookmark as a compact row (the board's "List" view): small thumbnail,
// title and details, a kind tag and the same actions menu as a wall tile.
//
// Layout idea: the thumbnail + text are ONE link, and the tag and buttons are
// SIBLINGS of it in a flex row. A <button> inside an <a> is invalid HTML (the
// same reason wall tiles keep their controls outside the link). The tag column
// has a fixed width, so it lines up from row to row.
export function BookmarkRow({
	bookmark,
	collectionName,
	selection,
	action,
}: {
	bookmark: Bookmark;
	// An extra button before the menu (the Later page's "Done"). The thumbnail
	// shrinks on phones to leave the title room.
	action?: ReactNode;
	// Present only while the board is in select mode (see PagedBookmarks).
	selection?: Selection;
	// Collection to show next to the site name.
	collectionName?: string;
}) {
	const isVideo = bookmark.kind === "youtube";

	// The title / details column, shared by the video and the link layouts.
	const text = (
		<span className="flex min-w-0 flex-1 flex-col gap-1">
			<span className="line-clamp-2 text-base leading-snug font-semibold tracking-tight transition-colors group-hover:text-brand sm:line-clamp-1">
				{bookmark.title ?? bookmark.url}
			</span>
			{/* A generated summary takes the description's slot (one line); both
			    are secondary text so showing them together would repeat. */}
			{bookmark.summary ? (
				<span className="line-clamp-1 hidden text-sm text-muted-foreground sm:block">
					{bookmark.summary}
				</span>
			) : !isVideo && bookmark.description ? (
				<span className="line-clamp-1 hidden text-sm text-muted-foreground sm:block">
					{bookmark.description}
				</span>
			) : null}
			<span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
				{bookmark.durationSeconds && (
					<span className="shrink-0 font-bold text-foreground">
						{durationLabel(bookmark.durationSeconds)}
						{!isVideo && " read"}
					</span>
				)}
				<span className="truncate">
					{isVideo && bookmark.description
						? `${bookmark.description} · youtube.com`
						: getDomain(bookmark.url)}
				</span>
				{collectionName && (
					<>
						<span aria-hidden="true">·</span>
						<Folder className="size-3 shrink-0" aria-hidden="true" />
						<span className="truncate" title={`Collection: ${collectionName}`}>
							{collectionName}
						</span>
					</>
				)}
				{bookmark.tags && bookmark.tags.length > 0 && (
					// Hidden on small screens: a row there is already title + domain.
					<span className="hidden shrink-0 items-center gap-1 lg:flex">
						{bookmark.tags.slice(0, 3).map((tag) => (
							<span key={tag}>#{tag}</span>
						))}
					</span>
				)}
			</span>
		</span>
	);

	return (
		<div className="relative flex items-center gap-3 p-3 sm:gap-4 sm:px-4">
			{selection && (
				// In select mode the circle sits in the flow (so the row content
				// shifts right instead of being covered); clicks are handled by the
				// overlay button below.
				<span
					className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${
						selection.selected
							? "border-brand bg-brand text-white dark:text-background"
							: "border-muted-foreground/50"
					}`}
				>
					{selection.selected && (
						<Check className="size-3.5" aria-hidden="true" />
					)}
				</span>
			)}
			{isVideo && bookmark.embedUrl ? (
				// Videos: the thumbnail opens the player dialog, and the title is a
				// separate link to YouTube. They are siblings (not nested) because a
				// <button> inside an <a> is invalid HTML.
				<>
					<VideoDialog
						id={bookmark.id}
						startAt={bookmark.positionSeconds}
						embedUrl={bookmark.embedUrl}
						url={bookmark.url}
						title={bookmark.title ?? "YouTube video"}
						channel={bookmark.description}
					>
						<button
							type="button"
							aria-label={`Play video: ${bookmark.title ?? bookmark.url}`}
							className="shrink-0 rounded-lg"
						>
							<Thumb bookmark={bookmark} isVideo={isVideo} narrow={!!action} />
						</button>
					</VideoDialog>
					<a
						href={bookmark.url}
						target="_blank"
						rel="noopener noreferrer"
						className="group flex min-w-0 flex-1 items-center"
					>
						{text}
					</a>
				</>
			) : (
				<a
					href={bookmark.url}
					target="_blank"
					rel="noopener noreferrer"
					// `min-w-0` lets this flex child shrink below its content width, which
					// is what makes the `truncate` / `line-clamp` classes inside work.
					className="group flex min-w-0 flex-1 items-center gap-3 sm:gap-4"
				>
					<Thumb bookmark={bookmark} isVideo={isVideo} narrow={!!action} />
					{text}
				</a>
			)}
			{/* Fixed-width column: the tags of every row start at the same x. Hidden
			    on phones, where the thumbnail and title already say what it is. */}
			<div className="hidden w-20 shrink-0 sm:flex">
				<KindTag kind={isVideo ? "video" : "link"} />
			</div>
			{action}
			<BookmarkActions
				bookmark={bookmark}
				className="bg-transparent text-muted-foreground"
			/>
			{selection && (
				// Same trick as the card: one transparent button over the whole row,
				// so a click anywhere toggles the row instead of opening the link.
				<button
					type="button"
					aria-pressed={selection.selected}
					aria-label={`Select ${bookmark.title ?? bookmark.url}`}
					onClick={selection.onToggle}
					className={`absolute inset-0 z-10 transition-colors ${
						selection.selected
							? "bg-brand/10 ring-2 ring-brand ring-inset"
							: "hover:bg-foreground/5"
					}`}
				/>
			)}
		</div>
	);
}

// 16:9 thumbnail. Videos are NOT embedded here: a list can be long and every
// player is a heavy iframe, so clicking the row opens the video on YouTube.
function Thumb({
	bookmark,
	isVideo,
	narrow,
}: {
	bookmark: Bookmark;
	isVideo: boolean;
	narrow: boolean;
}) {
	const { broken, imageProps } = useBrokenImage();
	const showImage = bookmark.image && !broken;
	// Favicons are tiny; stretched over the thumbnail they go blurry, so they
	// are shown small and centered (same rule as the grid card).
	const isFavicon = bookmark.image?.includes("google.com/s2/favicons");

	return (
		<span
			className={`relative flex aspect-video ${narrow ? "w-20" : "w-24"} shrink-0 items-center justify-center overflow-hidden rounded-xl sm:w-32 ${coverTint(getDomain(bookmark.url))}`}
		>
			{showImage && isFavicon ? (
				<img
					src={bookmark.image ?? undefined}
					alt=""
					className="size-8 rounded-md"
					loading="lazy"
					{...imageProps}
				/>
			) : showImage ? (
				<img
					src={bookmark.image ?? undefined}
					alt=""
					className={`size-full object-cover ${imageOutline}`}
					loading="lazy"
					referrerPolicy="no-referrer"
					{...imageProps}
				/>
			) : (
				// Too small for a sticker: the site's initial does the job.
				<span
					className="font-display text-xl font-black uppercase"
					aria-hidden="true"
				>
					{getDomain(bookmark.url).charAt(0)}
				</span>
			)}
			{isVideo && (
				<span className="absolute inset-0 flex items-center justify-center bg-black/20">
					<span className="flex size-8 items-center justify-center rounded-full bg-white text-brand shadow-sm">
						<Play
							className="size-3 translate-x-px fill-current"
							aria-hidden="true"
						/>
					</span>
				</span>
			)}
		</span>
	);
}
