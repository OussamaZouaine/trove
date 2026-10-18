import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, FolderInput } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "#/components/ui/command";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { setBookmarkCollection } from "#/server/collections";

// CONCEPT: `getRouteApi("/_app")` gives typed access to another route's hooks
// from a component that lives outside that route's file. The collection names
// are loaded once by the `_app` layout route (see _app.tsx), so every card can
// read them without fetching again. Next.js equivalent: data from a parent
// layout passed down through context.
const layoutRoute = getRouteApi("/_app");

// The sentinel for "no collection": command items are identified by a string, so
// the word stands in for null and is mapped back on save.
const NONE = "none";

// The folder button on a card: a popover with a search box over a short,
// scrollable list ("combobox" pattern: shadcn Popover + Command, which wraps the
// `cmdk` library). A plain dropdown lists every collection at once, which gets
// unwieldy with many; here you type a few letters and the list narrows, and the
// list never grows past about 16rem however many collections exist.
//
// It is also cheap: the popover's content is only mounted while open, so a
// board of hundreds of cards does not carry hundreds of copies of the list.
// (A Radix Select keeps all its options mounted per card, even when closed.)
// Everything reads theme tokens, so it follows light and dark mode.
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
	const [open, setOpen] = useState(false);
	const [moving, setMoving] = useState(false);
	const [error, setError] = useState("");

	const current = collectionId === null ? NONE : String(collectionId);
	const currentName = collections.find((c) => c.id === collectionId)?.name;

	async function handleSelect(value: string) {
		setOpen(false);
		// Choosing what is already chosen is a no-op, not a request.
		if (value === current) return;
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

	return (
		<Popover open={open} onOpenChange={setOpen}>
			{/* Colour tells the state: purple when the bookmark is in a collection,
			    red when the last move failed. */}
			<PopoverTrigger asChild>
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
			</PopoverTrigger>
			{/* `p-0` because the Command inside draws its own padding and border;
			    `align="end"` lines the popover up with the button's right edge. */}
			<PopoverContent align="end" className="w-64 p-0">
				<Command>
					<CommandInput placeholder="Find a collection..." />
					{/* Capped height: the list scrolls inside instead of growing. */}
					<CommandList className="max-h-64">
						<CommandEmpty>No collection found.</CommandEmpty>
						<CommandGroup>
							{/* `value` is the id (unique, safe), `keywords` is what the search
							    box matches against: the name. Names are not used as values
							    because cmdk treats them case-insensitively. */}
							<CommandItem
								value={NONE}
								keywords={["no collection", "none", "remove"]}
								onSelect={handleSelect}
							>
								<span className="grow truncate">No collection</span>
								<Check
									className={`size-4 ${current === NONE ? "opacity-100" : "opacity-0"}`}
									aria-hidden="true"
								/>
							</CommandItem>
							{collections.map((c) => (
								<CommandItem
									key={c.id}
									value={String(c.id)}
									keywords={[c.name]}
									onSelect={handleSelect}
								>
									<span className="grow truncate">{c.name}</span>
									<Check
										className={`size-4 ${current === String(c.id) ? "opacity-100" : "opacity-0"}`}
										aria-hidden="true"
									/>
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
