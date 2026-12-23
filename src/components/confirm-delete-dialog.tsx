import { Trash2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { StickerAlertContent } from "#/components/sticker-alert";
import { TrashSticker } from "#/components/stickers";
import { AlertDialog, AlertDialogTrigger } from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";

// The trash button + confirmation dialog for deleting a collection. (Deleting a
// bookmark has no dialog: it offers Undo in a toast instead.)
//
// Behaviour (shadcn AlertDialog, UI SDK underneath):
//  - the dialog names the item, so the user knows exactly what is about to go;
//  - keyboard focus starts on "Cancel", so pressing Enter by reflex is the
//    safe answer;
//  - while the request runs the dialog stays open and can't be dismissed or
//    submitted twice; a failure is shown inside it, where the user is looking.
export function ConfirmDeleteDialog({
	triggerLabel,
	title,
	description,
	subject,
	onConfirm,
	trigger,
}: {
	// Accessible name of the trash button, e.g. "Delete bookmark".
	triggerLabel: string;
	// The dialog's question, e.g. "Delete this bookmark?".
	title: string;
	// What will happen, in plain words.
	description: string;
	// The item's own name, shown in a quote box so there is no doubt which one.
	subject: string;
	// Does the deletion. Throw (or reject) to show an error and keep the dialog.
	onConfirm: () => Promise<void>;
	// Replaces the default small trash icon button, for places with more room
	// (the page header uses a labelled "Delete" button).
	trigger?: ReactElement;
}) {
	const [open, setOpen] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [error, setError] = useState("");

	async function handleConfirm() {
		setDeleting(true);
		setError("");
		try {
			await onConfirm();
			setOpen(false);
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not delete.");
		} finally {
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
			{/* `render` makes our Button the trigger itself, so there is no extra
			    wrapper element inside the card's corner. */}
			<AlertDialogTrigger
				render={
					trigger ?? (
						<Button
							type="button"
							variant="secondary"
							size="icon"
							className="bg-background/90 shadow-sm hover:bg-destructive/10 hover:text-destructive"
							aria-label={triggerLabel}
						>
							<Trash2 aria-hidden="true" />
						</Button>
					)
				}
			/>
			<StickerAlertContent
				art={<TrashSticker className="size-24 -rotate-6" />}
				title={title}
				description={description}
				error={error}
				busy={deleting}
				confirmLabel={deleting ? "Deleting..." : "Delete"}
				onConfirm={handleConfirm}
			>
				{/* Clamped to two lines so a very long name can't stretch the dialog. */}
				<p className="line-clamp-2 rounded-2xl bg-muted px-4 py-2.5 text-center text-sm font-semibold break-words">
					{subject}
				</p>
			</StickerAlertContent>
		</AlertDialog>
	);
}
