import { getRouteApi } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { type ReactNode, useState } from "react";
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

// CONCEPT: `getRouteApi("/_app")` gives typed access to another route's hooks
// from a component that lives outside that route's file. The collection names
// are loaded once by the `_app` layout route (see _app.tsx), so every picker
// can read them without fetching again. Next.js equivalent: data from a parent
// layout passed down through context.
const layoutRoute = getRouteApi("/_app");

// Command items are identified by a string, so this word stands in for "no
// collection" (null) and is mapped back in `onPick`.
const NONE = "none";

// A searchable "choose a collection" popover: a search box over a short,
// scrollable list ("combobox" pattern: shadcn Popover + Command, which wraps the
// `cmdk` library). A plain dropdown lists every collection at once, which gets
// unwieldy with many; here you type a few letters and the list narrows, and it
// never grows past about 16rem however many collections exist.
//
// It is cheap: the popover's content is only mounted while open, so a board of
// hundreds of cards does not carry hundreds of copies of the list. And it reads
// theme tokens, so it follows light and dark mode.
//
// One component, two uses: the folder button on each card (MoveToCollection)
// and the "Move to..." button in the select-mode bar (PagedBookmarks). The
// caller supplies the trigger button as `children` and decides what picking does.
export function CollectionPicker({
	children,
	onPick,
	current,
	disabled,
	side,
	align = "end",
}: {
	// The button that opens the picker.
	children: ReactNode;
	// Called with the chosen collection id, or null for "No collection".
	onPick: (collectionId: number | null) => void;
	// Collection to show a check next to. `null` = "No collection" is current;
	// leave it out when there is no single current value (a bulk move).
	current?: number | null;
	disabled?: boolean;
	// Which side to open on. Left unset, Radix picks the side with room (and
	// flips if it would run off screen); the select-mode bar sits at the bottom
	// of the window, so it passes "top".
	side?: "top" | "bottom";
	align?: "start" | "center" | "end";
}) {
	const collections = layoutRoute.useLoaderData();
	const [open, setOpen] = useState(false);

	const currentValue =
		current === undefined
			? undefined
			: current === null
				? NONE
				: String(current);

	function handleSelect(value: string) {
		setOpen(false);
		onPick(value === NONE ? null : Number(value));
	}

	return (
		<Popover open={open && !disabled} onOpenChange={setOpen}>
			<PopoverTrigger asChild>{children}</PopoverTrigger>
			{/* `p-0` because the Command inside draws its own padding and border. */}
			<PopoverContent align={align} side={side} className="w-64 p-0">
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
									className={`size-4 ${currentValue === NONE ? "opacity-100" : "opacity-0"}`}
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
										className={`size-4 ${currentValue === String(c.id) ? "opacity-100" : "opacity-0"}`}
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
