import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ConfirmDeleteDialog } from "#/components/confirm-delete-dialog";
import { deleteCollection } from "#/server/collections";

// The trash button on a collection card. The message says what really happens:
// the bookmarks inside are kept (the foreign key is `ON DELETE SET NULL`), only
// the grouping goes away. The dialog itself is shared: see ConfirmDeleteDialog.
export function DeleteCollectionButton({
	id,
	name,
	count,
}: {
	id: number;
	name: string;
	// How many bookmarks are in it, so the message can be concrete.
	count: number;
}) {
	const router = useRouter();
	const remove = useServerFn(deleteCollection);

	const kept =
		count === 0
			? "It is empty, so no bookmarks are affected."
			: `Its ${count === 1 ? "1 bookmark is" : `${count.toLocaleString("en-US")} bookmarks are`} kept: ${count === 1 ? "it" : "they"} just won't belong to a collection any more.`;

	return (
		<ConfirmDeleteDialog
			triggerLabel="Delete collection"
			title="Delete this collection?"
			description={`${kept} The collection itself cannot be restored.`}
			subject={name}
			onConfirm={async () => {
				await remove({ data: { id } });
				// Reloads the Collections page and the layout's collection list (the
				// "Move to..." menus), so the deleted one disappears everywhere.
				await router.invalidate();
			}}
		/>
	);
}
