import { Plus } from "lucide-react";
import { useState } from "react";
import { AddBookmarkForm } from "#/components/add-bookmark-form";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import { useShortcut } from "#/hooks/use-shortcut";

// The header's "New bookmark" button: it opens a small dialog with the same
// form as the board's panel, so a link can be saved from any page without
// scrolling back to the top. Passing `collectionId` (on a collection's page)
// files the new bookmark straight into that collection.
//
// Pressing `N` anywhere outside a text field opens the same dialog. Pages that
// have no visible button mount this with `showTrigger={false}` so the shortcut
// still works there.
export function NewBookmarkDialog({
	collectionId,
	showTrigger = true,
}: {
	collectionId?: number;
	showTrigger?: boolean;
}) {
	const [open, setOpen] = useState(false);

	useShortcut("n", () => setOpen(true));

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			{showTrigger && (
				<DialogTrigger
					render={
						<Button
							type="button"
							size="sm"
							className="h-9 w-9 px-0 sm:w-auto sm:gap-1.5 sm:px-3"
							aria-keyshortcuts="n"
						/>
					}
				>
					<Plus aria-hidden="true" />
					{/* Icon-only on phones, so the header's actions fit next to the
					    breadcrumb; the label stays for screen readers. */}
					<span className="hidden sm:inline">New bookmark</span>
					<span className="sr-only sm:hidden">New bookmark</span>
					<kbd className="hidden h-5 min-w-5 items-center justify-center rounded border border-primary-foreground/25 bg-primary-foreground/10 px-1 font-sans text-[11px] font-medium text-primary-foreground/80 sm:inline-flex">
						<span aria-hidden="true">N</span>
					</kbd>
				</DialogTrigger>
			)}
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>New bookmark</DialogTitle>
					<DialogDescription>
						{collectionId === undefined
							? "Paste any link. Videos get a player, pages get a preview."
							: "Paste any link. It will be saved into this collection."}
					</DialogDescription>
				</DialogHeader>
				<AddBookmarkForm
					collectionId={collectionId}
					autoFocus
					onAdded={() => setOpen(false)}
				/>
			</DialogContent>
		</Dialog>
	);
}
