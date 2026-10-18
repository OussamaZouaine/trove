import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
import { deleteBookmark } from "#/server/bookmarks";

// Delete with a confirmation dialog (shadcn AlertDialog, the same one used for
// "Delete all bookmarks" in Settings). It replaces the old inline "Delete? Yes /
// No" that popped open inside the card corner: that one was cramped, covered the
// card's own buttons, and gave no hint WHICH bookmark was about to go.
//
// The dialog names the bookmark, focuses "Cancel" first (Radix does this for
// alert dialogs, so pressing Enter by reflex is the safe answer), shows a
// failure inside the dialog where the user is looking, and stays open while the
// request runs so it can't be double-submitted.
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

	const [open, setOpen] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [error, setError] = useState("");

	async function handleDelete() {
		setDeleting(true);
		setError("");
		try {
			await remove({ data: { id } });
			setOpen(false);
			// Re-run the route loader so the card disappears.
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not delete.");
			setDeleting(false);
		}
	}

	return (
		<AlertDialog
			open={open}
			onOpenChange={(next) => {
				// Escape and Cancel must not interrupt a delete in progress.
				if (deleting) return;
				setOpen(next);
				setError("");
			}}
		>
			{/* `asChild` makes our Button the trigger itself, so there is no extra
			    wrapper element inside the card's corner. */}
			<AlertDialogTrigger asChild>
				<Button
					type="button"
					variant="secondary"
					size="icon-sm"
					className="bg-background/90 shadow-sm hover:bg-destructive/10 hover:text-destructive"
					aria-label="Delete bookmark"
				>
					<Trash2 aria-hidden="true" />
				</Button>
			</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Delete this bookmark?</AlertDialogTitle>
					<AlertDialogDescription>
						It will be removed from your board and from its collection. This
						cannot be undone.
					</AlertDialogDescription>
				</AlertDialogHeader>
				{/* The bookmark's name in a quote box, clamped to two lines so a very
				    long title can't stretch the dialog. */}
				<p className="line-clamp-2 rounded-lg bg-muted px-3 py-2 text-sm font-medium break-words">
					{title}
				</p>
				{error && (
					<p role="alert" className="text-sm font-medium text-destructive">
						{error}
					</p>
				)}
				<AlertDialogFooter>
					<AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
					{/* Radix closes the dialog on any Action click by default;
					    `preventDefault` keeps it open while the request runs. */}
					<AlertDialogAction
						variant="destructive"
						disabled={deleting}
						onClick={(event) => {
							event.preventDefault();
							handleDelete();
						}}
					>
						{deleting ? "Deleting..." : "Delete"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
