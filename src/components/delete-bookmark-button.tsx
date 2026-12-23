import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { menuRowClass } from "#/components/bookmark-actions";
import { ConfirmDeleteDialog } from "#/components/confirm-delete-dialog";
import { Button } from "#/components/ui/button";
import { deleteBookmark } from "#/server/bookmarks";

// The "Delete" row in a bookmark's menu. The dialog itself (names the
// bookmark, focuses Cancel, handles errors) is shared: see ConfirmDeleteDialog.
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

	return (
		<ConfirmDeleteDialog
			triggerLabel="Delete bookmark"
			title="Delete this bookmark?"
			description="It will be removed from your board and from its collection. This cannot be undone."
			subject={title}
			trigger={
				<Button
					type="button"
					variant="ghost"
					className={`${menuRowClass} text-destructive hover:bg-destructive/10 hover:text-destructive`}
				>
					<Trash2 aria-hidden="true" />
					Delete bookmark
				</Button>
			}
			onConfirm={async () => {
				await remove({ data: { id } });
				// Re-run the route loader so the card disappears.
				await router.invalidate();
			}}
		/>
	);
}
