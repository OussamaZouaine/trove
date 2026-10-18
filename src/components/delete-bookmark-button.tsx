import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ConfirmDeleteDialog } from "#/components/confirm-delete-dialog";
import { deleteBookmark } from "#/server/bookmarks";

// The trash button on a bookmark card or row. The dialog itself (names the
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
			onConfirm={async () => {
				await remove({ data: { id } });
				// Re-run the route loader so the card disappears.
				await router.invalidate();
			}}
		/>
	);
}
