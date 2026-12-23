import { Ellipsis } from "lucide-react";
import { DeleteBookmarkButton } from "#/components/delete-bookmark-button";
import { MoveToCollection } from "#/components/move-to-collection";
import { SummarizeBookmarkButton } from "#/components/summarize-bookmark-button";
import { Button } from "#/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import type { bookmarks } from "#/db/schema.server";

type Bookmark = typeof bookmarks.$inferSelect;

// The one "more" button on a card or list row. The collection picker and the
// delete dialog open from INSIDE this popover: UI SDK nests them, so the menu
// stays mounted (and they stay alive) while they are open.
export function BookmarkActions({
	bookmark,
	className,
}: {
	bookmark: Bookmark;
	className?: string;
}) {
	const title = bookmark.title ?? bookmark.url;
	return (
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
				<SummarizeBookmarkButton bookmark={bookmark} />
				<MoveToCollection
					bookmarkId={bookmark.id}
					collectionId={bookmark.collectionId}
				/>
				<DeleteBookmarkButton id={bookmark.id} title={title} />
			</PopoverContent>
		</Popover>
	);
}

// Shared look of the rows inside that menu.
export const menuRowClass = "h-10 w-full justify-start gap-2.5 rounded-xl px-3";
