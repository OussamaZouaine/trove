import { ChevronDown, X } from "lucide-react";
import type { ReactNode } from "react";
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

export type TagCount = { tag: string; count: number };

// Chips shown on the page; the rest are behind "More".
const VISIBLE = 6;

const chipClass =
	"inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-[color,background-color,scale] duration-210 ease-release active:scale-[0.96]";

// The board's tag row: the most used tags as toggle chips, plus a searchable
// "More" list. `selected` lives in the URL; several tags narrow the results.
export function TagFilter({
	tags,
	selected,
	onToggle,
}: {
	tags: TagCount[];
	selected: string[];
	onToggle: (tag: string) => void;
}) {
	// Selected tags stay first so they can always be switched off, including
	// when nothing matches and the server returns no counts for them.
	const chosen = selected.map((tag) => ({
		tag,
		count: tags.find((item) => item.tag === tag)?.count ?? 0,
	}));
	const others = tags.filter((item) => !selected.includes(item.tag));
	const room = Math.max(0, VISIBLE - chosen.length);
	const shown = [...chosen, ...others.slice(0, room)];
	const rest = others.slice(room);

	return (
		// One scrolling line on phones, wrapping from `sm`. The padding keeps
		// focus rings from being clipped by the scroll box.
		<fieldset
			aria-label="Filter by tag"
			className="-m-1 flex min-w-0 gap-2 overflow-x-auto p-1 [scrollbar-width:none] sm:flex-wrap"
		>
			{shown.map(({ tag, count }) => {
				const on = selected.includes(tag);
				return (
					<button
						key={tag}
						type="button"
						aria-pressed={on}
						onClick={() => onToggle(tag)}
						className={`${chipClass} ${
							on
								? "border-foreground bg-foreground text-background"
								: "bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground"
						}`}
					>
						<span className="max-w-40 truncate">#{tag}</span>
						<span className="text-xs font-medium tabular-nums opacity-70">
							{count.toLocaleString("en-US")}
						</span>
					</button>
				);
			})}
			{rest.length > 0 && (
				<Popover>
					<PopoverTrigger
						render={
							<button
								type="button"
								className={`${chipClass} bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground`}
							>
								More
								<ChevronDown className="size-4" aria-hidden="true" />
							</button>
						}
					/>
					<PopoverContent align="start" className="w-64 p-0">
						<Command onAction={(picked) => onToggle(String(picked))}>
							<CommandInput placeholder="Find a tag..." />
							<CommandList className="max-h-64">
								<CommandEmpty>No tag found.</CommandEmpty>
								<CommandGroup>
									{rest.map((item) => (
										<CommandItem
											key={item.tag}
											value={item.tag}
											keywords={[item.tag]}
										>
											<span className="grow truncate">#{item.tag}</span>
											<span className="text-xs text-muted-foreground">
												{item.count.toLocaleString("en-US")}
											</span>
										</CommandItem>
									))}
								</CommandGroup>
							</CommandList>
						</Command>
					</PopoverContent>
				</Popover>
			)}
		</fieldset>
	);
}

export type ActiveFilter = {
	key: string;
	label: ReactNode;
	// Says what the button removes, for screen readers.
	name: string;
	onRemove: () => void;
};

// What is filtering the board right now, each removable, plus "Clear all".
export function ActiveFilters({
	shown,
	total,
	filters,
	onClear,
}: {
	shown: number;
	total: number;
	filters: ActiveFilter[];
	onClear: () => void;
}) {
	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<output className="text-muted-foreground">
				Showing {shown.toLocaleString("en-US")} of{" "}
				{total.toLocaleString("en-US")} for
			</output>
			{filters.map((filter) => (
				<button
					key={filter.key}
					type="button"
					onClick={filter.onRemove}
					aria-label={`Remove filter: ${filter.name}`}
					className="inline-flex h-11 max-w-full items-center gap-1.5 rounded-full bg-muted pr-2.5 pl-3.5 font-semibold transition-colors hover:bg-accent"
				>
					<span className="max-w-48 truncate">{filter.label}</span>
					<X className="size-4 text-muted-foreground" aria-hidden="true" />
				</button>
			))}
			<button
				type="button"
				onClick={onClear}
				className="ml-auto h-11 rounded-full px-3 font-semibold text-brand hover:bg-accent"
			>
				Clear all
			</button>
		</div>
	);
}
