import {
	Command,
	CommandInput,
	CommandItem,
	CommandList,
} from "@ui-sdk/react/command";
import { CheckIcon, PlusIcon, SearchIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Collection } from "../lib/api";

// Item values. Real collections use their id, which is never one of these.
const NONE = "none";
const CREATE = "create";

const itemClass =
	"flex h-9 shrink-0 cursor-default items-center gap-2 rounded-xl px-2.5 text-sm outline-hidden select-none data-highlighted:bg-muted aria-disabled:opacity-50 data-checked:font-semibold";

// The list is part of the popup's layout on purpose: a floating dropdown closed
// itself inside the small extension window. Don't move this into a Select.
export function CollectionPicker({
	collections,
	selectedId,
	onSelect,
	onCreate,
	creatable,
	disabled,
}: {
	collections: Collection[];
	/** "" means no collection. */
	selectedId: string;
	onSelect: (id: string) => void;
	/** Resolves to false when it failed, so the typed name is kept. */
	onCreate: (name: string) => Promise<boolean>;
	creatable: boolean;
	disabled?: boolean;
}) {
	const [query, setQuery] = useState("");
	const name = query.trim();
	const needle = name.toLowerCase();
	const matches = collections.filter((collection) =>
		collection.name.toLowerCase().includes(needle),
	);
	const canCreate =
		creatable &&
		needle !== "" &&
		!collections.some((c) => c.name.toLowerCase() === needle);

	const rows = [
		...(needle === "" ? [{ value: NONE, label: "No collection" }] : []),
		...matches.map((c) => ({ value: String(c.id), label: c.name })),
	];
	const current = selectedId || NONE;
	const listRef = useRef<HTMLDivElement>(null);

	// Keeps the chosen row in view. A frame later, because Command moves its
	// own scroll after the rows or the search change.
	useEffect(() => {
		const frame = requestAnimationFrame(() => {
			listRef.current
				?.querySelector(`[data-row="${current}"]`)
				?.scrollIntoView({ block: "nearest" });
		});
		return () => cancelAnimationFrame(frame);
	}, [current, collections.length]);

	async function act(value: string) {
		if (value === CREATE) {
			if (!(await onCreate(name))) return;
		} else onSelect(value === NONE ? "" : value);
		setQuery("");
	}

	return (
		<Command
			// Filtering is done above so "Create" can sit under the matches.
			filter={false}
			query={query}
			onQueryChange={setQuery}
			onAction={act}
			// Arrow keys start from the chosen row, not the top.
			defaultValue={current}
			className="flex flex-col rounded-2xl border border-border bg-card p-1"
		>
			<div className="flex items-center gap-2 px-2.5">
				<SearchIcon
					className="size-4 shrink-0 text-muted-foreground"
					aria-hidden="true"
				/>
				<CommandInput
					aria-label="Find or create a collection"
					placeholder="Find or create a collection"
					maxLength={60}
					disabled={disabled}
					className="h-9 w-full bg-transparent text-sm outline-hidden placeholder:text-muted-foreground"
				/>
			</div>
			<CommandList
				ref={listRef}
				className="flex max-h-48 flex-col overflow-y-auto border-t border-border pt-1"
			>
				{rows.map((row) => (
					<CommandItem
						key={row.value}
						value={row.value}
						disabled={disabled}
						data-checked={row.value === current || undefined}
						data-row={row.value}
						className={itemClass}
					>
						<span className="min-w-0 flex-1 truncate">{row.label}</span>
						{row.value === current && (
							<CheckIcon className="size-4 shrink-0 text-brand" />
						)}
					</CommandItem>
				))}
				{canCreate && (
					<CommandItem value={CREATE} className={itemClass}>
						<PlusIcon className="size-4 shrink-0 text-brand" />
						<span className="min-w-0 flex-1 truncate">Create “{name}”</span>
					</CommandItem>
				)}
			</CommandList>
		</Command>
	);
}
