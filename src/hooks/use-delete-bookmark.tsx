import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { TrashSticker } from "#/components/stickers";
import { deleteBookmark, undoDeleteBookmark } from "#/server/bookmarks";

// Deletes right away and offers Undo in a toast instead of asking first. Used by
// a bookmark's menu and the command palette. Resolves to false if it failed.
export function useDeleteBookmark() {
	const router = useRouter();
	const remove = useServerFn(deleteBookmark);
	const undo = useServerFn(undoDeleteBookmark);

	// `title` is what the user knows it as: its title, or its URL when untitled.
	return async (id: number, title: string) => {
		try {
			await remove({ data: { id } });
			toast("Bookmark deleted", {
				icon: <TrashSticker className="size-8 -rotate-6" />,
				description: <span className="line-clamp-1 break-all">{title}</span>,
				duration: 8000,
				action: {
					label: "Undo",
					// Runs after the caller is gone (the card unmounts with the
					// delete), so it only touches the router and the toast.
					onClick: async () => {
						try {
							await undo({ data: { id } });
							await router.invalidate();
						} catch (e) {
							toast.error(e instanceof Error ? e.message : "Could not undo.");
						}
					},
				},
			});
			// Re-run the route loader so the card disappears.
			await router.invalidate();
			return true;
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not delete.");
			return false;
		}
	};
}
