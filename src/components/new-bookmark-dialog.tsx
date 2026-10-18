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

// The header's "New bookmark" button: it opens a small dialog with the same
// form as the board's panel, so a link can be saved from any page without
// scrolling back to the top. Passing `collectionId` (on a collection's page)
// files the new bookmark straight into that collection.
export function NewBookmarkDialog({ collectionId }: { collectionId?: number }) {
	const [open, setOpen] = useState(false);

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button type="button" size="sm" className="h-9 px-3">
					<Plus aria-hidden="true" />
					{/* Icon-only on phones, so the header's actions fit next to the
					    breadcrumb; the label stays for screen readers. */}
					<span className="hidden sm:inline">New bookmark</span>
					<span className="sr-only sm:hidden">New bookmark</span>
				</Button>
			</DialogTrigger>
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
