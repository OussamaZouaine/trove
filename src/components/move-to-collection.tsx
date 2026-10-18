import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FolderInput } from "lucide-react";
import { useState } from "react";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
} from "#/components/ui/select";
import { setBookmarkCollection } from "#/server/collections";

// CONCEPT: `getRouteApi("/_app")` gives typed access to another route's hooks
// from a component that lives outside that route's file. The collection names
// are loaded once by the `_app` layout route (see _app.tsx), so every card can
// read them without fetching again. Next.js equivalent: data from a parent
// layout passed down through context.
const layoutRoute = getRouteApi("/_app");

// Radix Select items cannot have an empty-string value, so "no collection" is
// represented by this word instead (and mapped back to null on save).
const NONE = "none";

// The folder button on a card: click it and a menu lists "No collection" and
// every collection, with a check on the current one. It is shadcn's Select
// (Radix underneath) dressed as an icon button: Radix supplies the keyboard
// handling (arrows, type-to-search), focus management and screen-reader roles,
// and the menu reads the theme tokens (`bg-popover`, `text-popover-foreground`,
// `bg-accent`), so it follows light and dark mode by itself.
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

	async function handleChange(value: string) {
		setError("");
		setMoving(true);
		try {
			await move({
				data: {
					bookmarkId,
					collectionId: value === NONE ? null : Number(value),
				},
			});
			// Re-run loaders: on a collection page the bookmark leaves the list, on
			// the board its icon updates.
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not move");
		} finally {
			setMoving(false);
		}
	}

	const current = collections.find((c) => c.id === collectionId);

	return (
		<Select
			value={collectionId === null ? NONE : String(collectionId)}
			onValueChange={handleChange}
			disabled={moving}
		>
			{/* The trigger is restyled into an 8x8 icon button: no field border, a
			    translucent surface so it reads over card images in both themes, and
			    the dropdown chevron hidden (the last child svg) since an icon-only
			    button has no room for it. Colour tells the state: purple when the
			    bookmark is in a collection, red when the last move failed. */}
			<SelectTrigger
				size="sm"
				aria-label={
					current ? `Collection: ${current.name}. Change` : "Move to collection"
				}
				title={error || current?.name || "Move to collection"}
				className={`size-8 justify-center gap-0 border-0 bg-background/90 p-0 shadow-sm hover:bg-accent dark:bg-background/90 dark:hover:bg-accent [&>svg:last-child]:hidden ${
					error
						? "text-destructive"
						: collectionId === null
							? "text-muted-foreground"
							: "text-brand"
				}`}
			>
				<FolderInput className="size-4" aria-hidden="true" />
			</SelectTrigger>
			{/* `popper` opens the menu below the button, instead of covering the
			    card with the "item-aligned" default; `end` lines it up with the
			    button's right edge, since the buttons sit in the card's corner. */}
			<SelectContent position="popper" align="end" className="min-w-48">
				<SelectItem value={NONE}>No collection</SelectItem>
				{collections.map((c) => (
					<SelectItem key={c.id} value={String(c.id)}>
						{c.name}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
