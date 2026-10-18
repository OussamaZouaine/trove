import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FolderInput } from "lucide-react";
import { useState } from "react";
import { CollectionPicker } from "#/components/collection-picker";
import { Button } from "#/components/ui/button";
import { setBookmarkCollection } from "#/server/collections";

// Used only to show the current collection's name in the button's label.
const layoutRoute = getRouteApi("/_app");

// The folder button on a card: an icon button that opens the searchable
// CollectionPicker and moves this one bookmark to what you pick.
export function MoveToCollection({
	bookmarkId,
	collectionId,
}: {
	bookmarkId: number;
	collectionId: number | null;
}) {
	const collections = layoutRoute.useLoaderData();
	const router = useRouter();
	const move = useServerFn(setBookmarkCollection);
	const [moving, setMoving] = useState(false);
	const [error, setError] = useState("");

	const currentName = collections.find((c) => c.id === collectionId)?.name;

	async function handlePick(next: number | null) {
		// Choosing what is already chosen is a no-op, not a request.
		if (next === collectionId) return;
		setError("");
		setMoving(true);
		try {
			await move({ data: { bookmarkId, collectionId: next } });
			// Re-run loaders: on a collection page the bookmark leaves the list, on
			// the board its icon updates.
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not move");
		} finally {
			setMoving(false);
		}
	}

	return (
		<CollectionPicker
			current={collectionId}
			onPick={handlePick}
			disabled={moving}
		>
			{/* Colour tells the state: purple when the bookmark is in a collection,
			    red when the last move failed. */}
			<Button
				type="button"
				variant="secondary"
				size="icon-sm"
				disabled={moving}
				aria-label={
					currentName
						? `Collection: ${currentName}. Change`
						: "Move to collection"
				}
				title={error || currentName || "Move to collection"}
				className={`bg-background/90 shadow-sm hover:bg-accent ${
					error
						? "text-destructive"
						: collectionId === null
							? "text-muted-foreground"
							: "text-brand"
				}`}
			>
				<FolderInput aria-hidden="true" />
			</Button>
		</CollectionPicker>
	);
}
