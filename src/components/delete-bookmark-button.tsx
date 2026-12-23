import { Trash2 } from "lucide-react";
import { useState } from "react";
import { menuRowClass } from "#/components/bookmark-actions";
import { Button } from "#/components/ui/button";
import { useDeleteBookmark } from "#/hooks/use-delete-bookmark";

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
	const remove = useDeleteBookmark();
	const [deleting, setDeleting] = useState(false);

	async function handleDelete() {
		setDeleting(true);
		if (!(await remove(id, title))) setDeleting(false);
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
