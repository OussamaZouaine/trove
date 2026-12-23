import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FolderInput } from "lucide-react";
import { useState } from "react";
import { menuRowClass } from "#/components/bookmark-actions";
import { CollectionPicker } from "#/components/collection-picker";
import { Button } from "#/components/ui/button";
import { setBookmarkCollection } from "#/server/collections";

// Used only to show the current collection's name in the button's label.
const layoutRoute = getRouteApi("/_app");

// The collection row in a bookmark's menu: it opens the searchable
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
			<Button
				type="button"
				variant="ghost"
				disabled={moving}
				aria-label={
					currentName
						? `Collection: ${currentName}. Change`
						: "Move to collection"
				}
				title={error || undefined}
				className={`${menuRowClass} ${error ? "text-destructive" : ""}`}
			>
				<FolderInput aria-hidden="true" />
				<span className="min-w-0 truncate">
					{error || currentName || "Move to collection"}
				</span>
			</Button>
		</CollectionPicker>
	);
}
