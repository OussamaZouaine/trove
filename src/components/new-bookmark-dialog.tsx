import { useState } from "react";
import { AddBookmarkForm } from "#/components/add-bookmark-form";
import {
	bannerDialogClass,
	DialogBanner,
	dialogTitleClass,
} from "#/components/dialog-banner";
import { BookmarkSticker } from "#/components/stickers";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "#/components/ui/dialog";
import { useShortcut } from "#/hooks/use-shortcut";

// Pressing `N` anywhere outside a text field opens this dialog, so a link can
// be saved from any page without an ask bar. It has no visible button.
export function NewBookmarkDialog() {
	const [open, setOpen] = useState(false);

	useShortcut("n", () => setOpen(true));

	return <BookmarkDialog open={open} onOpenChange={setOpen} />;
}

// The dialog on its own, for the command palette.
export function BookmarkDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className={bannerDialogClass}>
				<DialogBanner className="bg-brand-soft">
					<BookmarkSticker className="size-24 -rotate-6" />
				</DialogBanner>
				<div className="flex min-w-0 flex-col gap-4 p-6">
					<div className="flex flex-col gap-1 text-center">
						<DialogTitle className={dialogTitleClass}>New bookmark</DialogTitle>
						<DialogDescription>
							Paste any link. Videos get a player, pages get a preview.
						</DialogDescription>
					</div>
					<AddBookmarkForm autoFocus onAdded={() => onOpenChange(false)} />
				</div>
			</DialogContent>
		</Dialog>
	);
}
