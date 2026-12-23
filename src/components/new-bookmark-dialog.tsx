import { useState } from "react";
import { AddBookmarkForm } from "#/components/add-bookmark-form";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { useShortcut } from "#/hooks/use-shortcut";

// Pressing `N` anywhere outside a text field opens this dialog, so a link can
// be saved from any page without an ask bar. It has no visible button.
export function NewBookmarkDialog() {
	const [open, setOpen] = useState(false);

	useShortcut("n", () => setOpen(true));

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>New bookmark</DialogTitle>
					<DialogDescription>
						Paste any link. Videos get a player, pages get a preview.
					</DialogDescription>
				</DialogHeader>
				<AddBookmarkForm autoFocus onAdded={() => setOpen(false)} />
			</DialogContent>
		</Dialog>
	);
}
