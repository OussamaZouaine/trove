import { Clock, ClockArrowDown, Ellipsis, Loader2 } from "lucide-react";
import { createPortal } from "react-dom";
import { DeleteBookmarkButton } from "#/components/delete-bookmark-button";
import { MoveToCollection } from "#/components/move-to-collection";
import { RemindMe } from "#/components/remind-me";
import {
	SummarizeBookmarkButton,
	useSummarize,
} from "#/components/summarize-bookmark-button";
import { Button } from "#/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import type { bookmarks } from "#/db/schema.server";
import { queueLabel, useQueue } from "#/hooks/use-queue";

type Bookmark = typeof bookmarks.$inferSelect;

// The one "more" button on a card or list row. The collection picker opens from
// INSIDE this popover: UI SDK nests them, so the menu stays mounted (and the
// picker stays alive) while it is open.
export function BookmarkActions({
	bookmark,
	className,
}: {
	bookmark: Bookmark;
	className?: string;
}) {
	const title = bookmark.title ?? bookmark.url;
	const { allowed, busy, error, summarize } = useSummarize(bookmark.id);
	const { add, remove, busy: queueing } = useQueue();
	return (
		<>
			{/* Portaled: the card hides this component's wrapper at rest, which
			    would hide the message with it. */}
			{error &&
				createPortal(
					<span
						role="alert"
						className="fixed bottom-4 left-1/2 z-50 w-max max-w-xs -translate-x-1/2 rounded-lg bg-destructive px-4 py-2 text-center text-sm text-white shadow-lg"
					>
						{error}
					</span>,
					document.body,
				)}
			<Popover>
				<PopoverTrigger
					render={
						<Button
							type="button"
							variant="secondary"
							size="icon-lg"
							className={className}
							aria-label={`Actions for ${title}`}
							title="Actions"
						/>
					}
				>
					<Ellipsis aria-hidden="true" />
				</PopoverTrigger>
				<PopoverContent align="end" className="w-60 gap-0.5 rounded-2xl p-1.5">
					<Button
						type="button"
						variant="ghost"
						className={menuRowClass}
						disabled={queueing}
						aria-busy={queueing}
						onClick={() =>
							bookmark.queuedAt ? remove(bookmark) : add(bookmark)
						}
					>
						{queueing ? (
							<Loader2
								className="animate-spin motion-reduce:animate-none"
								aria-hidden="true"
							/>
						) : bookmark.queuedAt ? (
							<ClockArrowDown aria-hidden="true" />
						) : (
							<Clock aria-hidden="true" />
						)}
						{bookmark.queuedAt ? "Remove from Later" : queueLabel(bookmark)}
					</Button>
					<RemindMe bookmarkId={bookmark.id} remindAt={bookmark.remindAt} />
					{allowed && (
						<SummarizeBookmarkButton
							done={bookmark.enrichStatus === "done"}
							busy={busy}
							onClick={summarize}
						/>
					)}
					<MoveToCollection
						bookmarkId={bookmark.id}
						collectionId={bookmark.collectionId}
					/>
					<DeleteBookmarkButton id={bookmark.id} title={title} />
				</PopoverContent>
			</Popover>
		</>
	);
}

// Shared look of the rows inside that menu.
export const menuRowClass = "h-10 w-full justify-start gap-2.5 rounded-xl px-3";
