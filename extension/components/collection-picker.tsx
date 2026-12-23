// The popup's grid of collections. One tap saves there, so it is a set of plain
// buttons rather than a select: nothing to open, and nothing that can close
// itself inside the small extension window.
import type { MouseEvent, ReactNode } from "react";
import type { Collection } from "../lib/api";
import { cn } from "../lib/utils";
import { FolderSticker, HomeSticker, SearchSticker } from "./stickers";

/** "" means no collection. */
export type Target = { id: string; name: string };

export const NO_COLLECTION: Target = { id: "", name: "No collection" };

export function filterCollections(collections: Collection[], query: string) {
	const needle = query.trim().toLowerCase();
	return collections.filter((c) => c.name.toLowerCase().includes(needle));
}

export function CollectionPicker({
	collections,
	lastId,
	query,
	onQueryChange,
	onPick,
	onSubmitQuery,
	creatable,
	disabled,
}: {
	collections: Collection[];
	lastId: string;
	query: string;
	onQueryChange: (query: string) => void;
	onPick: (id: string, closeTab: boolean) => void;
	/** Enter in the search box. */
	onSubmitQuery: (closeTab: boolean) => void;
	creatable: boolean;
	disabled: boolean;
}) {
	const name = query.trim();
	const matches = filterCollections(collections, query);
	const canCreate =
		creatable &&
		name !== "" &&
		!collections.some((c) => c.name.toLowerCase() === name.toLowerCase());

	return (
		<div className="flex flex-col gap-2">
			<div className="flex h-10 items-center gap-2 rounded-full bg-muted px-3 focus-within:ring-3 focus-within:ring-ring/30">
				<SearchSticker className="size-5 shrink-0" />
				<input
					aria-label="Find or create a collection"
					placeholder="Find or create a collection"
					maxLength={60}
					value={query}
					disabled={disabled}
					onChange={(e) => onQueryChange(e.target.value)}
					onKeyDown={(e) => {
						// Enter while an IME is composing only confirms the text.
						if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
						e.preventDefault();
						if (name !== "") onSubmitQuery(e.ctrlKey || e.metaKey);
					}}
					className="min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground"
				/>
			</div>

			<div className="grid max-h-52 grid-cols-3 gap-1.5 overflow-y-auto p-1">
				{matches.map((collection, index) => (
					<Tile
						key={collection.id}
						hotkey={name === "" && index < 9 ? String(index + 1) : undefined}
						last={String(collection.id) === lastId}
						disabled={disabled}
						label={collection.name}
						onClick={(e) =>
							onPick(String(collection.id), e.ctrlKey || e.metaKey)
						}
					>
						<FolderSticker
							color={collection.color}
							tone={collection.id}
							className="size-10"
						/>
					</Tile>
				))}
				{name === "" && (
					<Tile
						hotkey="0"
						last={lastId === ""}
						disabled={disabled}
						label={NO_COLLECTION.name}
						onClick={(e) => onPick("", e.ctrlKey || e.metaKey)}
					>
						<HomeSticker className="size-10" />
					</Tile>
				)}
				{canCreate && (
					<Tile
						last={false}
						disabled={disabled}
						label={`Create “${name}”`}
						onClick={(e) => onSubmitQuery(e.ctrlKey || e.metaKey)}
					>
						<span
							aria-hidden="true"
							className="flex size-10 items-center justify-center text-3xl font-light text-brand"
						>
							+
						</span>
					</Tile>
				)}
			</div>
		</div>
	);
}

function Tile({
	children,
	label,
	hotkey,
	last,
	disabled,
	onClick,
}: {
	children: ReactNode;
	label: string;
	hotkey?: string;
	/** The collection used last time, which Enter saves to. */
	last: boolean;
	disabled: boolean;
	onClick: (event: MouseEvent) => void;
}) {
	return (
		<button
			type="button"
			title={label}
			aria-keyshortcuts={hotkey}
			disabled={disabled}
			onClick={onClick}
			className={cn(
				"group relative flex min-w-0 flex-col items-center gap-0.5 rounded-2xl bg-card px-1.5 pt-2.5 pb-2 shadow-sm ring-1 ring-border transition-[scale,box-shadow] duration-200 ease-release outline-none hover:ring-2 hover:ring-brand/50 focus-visible:ring-3 focus-visible:ring-ring active:scale-[0.95] disabled:pointer-events-none disabled:opacity-50",
				last && "ring-2 ring-brand",
			)}
		>
			{hotkey && (
				<span
					aria-hidden="true"
					className="absolute top-1.5 left-2 text-[10px] font-bold text-muted-foreground"
				>
					{hotkey}
				</span>
			)}
			<span className="motion-safe:transition-transform motion-safe:group-hover:-rotate-8">
				{children}
			</span>
			<span className="w-full truncate text-xs font-semibold">{label}</span>
		</button>
	);
}
