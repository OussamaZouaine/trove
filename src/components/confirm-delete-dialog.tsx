import { Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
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

// The trash button + confirmation dialog shared by every "delete this one thing"
// control (bookmark cards, collection cards). Each caller only says WHAT is
// being deleted and what to run on confirm; the behaviour is the same everywhere,
// so it lives here once.
//
// Behaviour (shadcn AlertDialog, Radix underneath):
//  - the dialog names the item, so the user knows exactly what is about to go;
//  - keyboard focus starts on "Cancel" (Radix does this for alert dialogs), so
//    pressing Enter by reflex is the safe answer;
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
	trigger?: ReactNode;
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
			{/* `asChild` makes our Button the trigger itself, so there is no extra
			    wrapper element inside the card's corner. */}
			<AlertDialogTrigger asChild>
				{trigger ?? (
					<Button
						type="button"
						variant="secondary"
						size="icon-sm"
						className="bg-background/90 shadow-sm hover:bg-destructive/10 hover:text-destructive"
						aria-label={triggerLabel}
					>
						<Trash2 aria-hidden="true" />
					</Button>
				)}
			</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{title}</AlertDialogTitle>
					<AlertDialogDescription>{description}</AlertDialogDescription>
				</AlertDialogHeader>
				{/* Clamped to two lines so a very long name can't stretch the dialog. */}
				<p className="line-clamp-2 rounded-lg bg-muted px-3 py-2 text-sm font-medium break-words">
					{subject}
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
							handleConfirm();
						}}
					>
						{deleting ? "Deleting..." : "Delete"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
