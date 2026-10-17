import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FolderInput } from "lucide-react";
import { useState } from "react";
import { setBookmarkCollection } from "#/server/collections";

// CONCEPT: `getRouteApi("/_app")` gives typed access to another route's hooks
// from a component that lives outside that route's file. The collection names
// are loaded once by the `_app` layout route (see _app.tsx), so every card can
// read them without fetching again. Next.js equivalent: data from a parent
// layout passed down through context.
const layoutRoute = getRouteApi("/_app");

// The small "move to collection" control on a card. It is a native <select>
// made invisible and stretched over a folder icon: the browser supplies the
// dropdown, keyboard handling and screen-reader support for free, and we only
// style the icon. (A custom menu would need focus management and ARIA.)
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
	const [error, setError] = useState("");

	async function handleChange(value: string) {
		setError("");
		try {
			await move({
				data: { bookmarkId, collectionId: value === "" ? null : Number(value) },
			});
			// Re-run loaders: on a collection page the bookmark leaves the list, on
			// the board its icon updates.
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not move");
		}
	}

	return (
		<label
			className="relative inline-flex"
			title={error || "Move to collection"}
		>
			<span
				className={`inline-flex size-8 items-center justify-center rounded-md bg-background/90 shadow-sm ${
					error
						? "text-destructive"
						: collectionId === null
							? "text-muted-foreground"
							: "text-brand"
				}`}
			>
				<FolderInput className="size-4" aria-hidden="true" />
			</span>
			<select
				aria-label="Move to collection"
				value={collectionId ?? ""}
				onChange={(e) => handleChange(e.target.value)}
				className="absolute inset-0 size-full cursor-pointer opacity-0"
			>
				<option value="">No collection</option>
				{collections.map((c) => (
					<option key={c.id} value={c.id}>
						{c.name}
					</option>
				))}
			</select>
		</label>
	);
}
