import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { menuRowClass } from "#/components/bookmark-actions";
import { TrashSticker } from "#/components/stickers";
import { Button } from "#/components/ui/button";
import { deleteBookmark, undoDeleteBookmark } from "#/server/bookmarks";

// The "Delete" row in a bookmark's menu. It deletes right away and offers Undo
// in a toast instead of asking first.
export function DeleteBookmarkButton({
	id,
	title,
}: {
	id: number;
	// What the user knows this bookmark as: its title, or its URL when untitled.
	title: string;
}) {
	const router = useRouter();
	const remove = useServerFn(deleteBookmark);
	const undo = useServerFn(undoDeleteBookmark);
	const [deleting, setDeleting] = useState(false);

	// Runs after this button is gone (the card unmounts with the delete), so it
	// only touches the router and the toast, never local state.
	async function handleUndo() {
		try {
			await undo({ data: { id } });
			await router.invalidate();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not undo.");
		}
	}

	async function handleDelete() {
		setDeleting(true);
		try {
			await remove({ data: { id } });
			toast("Bookmark deleted", {
				icon: <TrashSticker className="size-8 -rotate-6" />,
				description: <span className="line-clamp-1 break-all">{title}</span>,
				duration: 8000,
				action: { label: "Undo", onClick: handleUndo },
			});
			// Re-run the route loader so the card disappears.
			await router.invalidate();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not delete.");
			setDeleting(false);
		}
	}

	return (
		<Button
			type="button"
			variant="ghost"
			className={`${menuRowClass} text-destructive hover:bg-destructive/10 hover:text-destructive`}
			disabled={deleting}
			onClick={handleDelete}
		>
			<Trash2 aria-hidden="true" />
			Delete bookmark
		</Button>
	);
}
