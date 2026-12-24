import { ChevronDown } from "lucide-react";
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
import { tagColor } from "#/lib/folder-colors";

export type TagCount = { tag: string; count: number };

// Chips shown on the page; the rest are behind "More".
const VISIBLE = 6;

const chipClass =
	"inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-[background-color,rotate,scale] duration-210 ease-release motion-safe:hover:-rotate-2 motion-safe:hover:scale-[1.04] active:scale-[0.96]";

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
	// Chips never move: the top ones keep their places, and a selected tag from
	// "More" (or one only the URL knows) joins at the end.
	const top = tags.slice(0, VISIBLE);
	const extra = selected
		.filter((tag) => !top.some((item) => item.tag === tag))
		.map((tag) => tags.find((item) => item.tag === tag) ?? { tag, count: 0 });
	const shown = [...top, ...extra];
	const rest = tags
		.slice(VISIBLE)
		.filter((item) => item.count > 0 && !selected.includes(item.tag));

	return (
		// One scrolling line on phones, wrapping from `sm`. The padding keeps the
		// selected ring from being clipped by the scroll box.
		<fieldset
			aria-label="Filter by tag"
			className="flex min-w-0 gap-2.5 overflow-x-auto p-1.5 [scrollbar-width:none] sm:flex-wrap"
		>
			{shown.map(({ tag, count }) => {
				const on = selected.includes(tag);
				return (
					<button
						key={tag}
						type="button"
						aria-pressed={on}
						// Adding it would leave nothing.
						disabled={!on && count === 0}
						onClick={() => onToggle(tag)}
						style={{ "--tag": tagColor(tag) } as React.CSSProperties}
						className={`${chipClass} ${
							on
								? "bg-(--tag) text-poster-ink ring-2 ring-foreground ring-offset-2 ring-offset-card"
								: "bg-(--tag)/20 hover:bg-(--tag)/35 disabled:pointer-events-none disabled:opacity-40"
						}`}
					>
						{/* Same width on and off, so the chips after it don't shift. */}
						<span
							aria-hidden="true"
							className="flex w-2.5 shrink-0 justify-center font-extrabold"
						>
							{on ? "✓" : <span className="size-2.5 rounded-full bg-(--tag)" />}
						</span>
						<span className="max-w-40 truncate">{tag}</span>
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
								className={`${chipClass} border-2 border-dashed hover:bg-accent`}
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

// How much the filters left, and the way back.
export function FilterSummary({
	shown,
	total,
	onClear,
}: {
	shown: number;
	total: number;
	onClear: () => void;
}) {
	return (
		<div className="flex items-center justify-between gap-3 px-2 text-sm">
			<output className="text-muted-foreground">
				Showing {shown.toLocaleString("en-US")} of{" "}
				{total.toLocaleString("en-US")}
			</output>
			<button
				type="button"
				onClick={onClear}
				className="h-11 rounded-full px-3 font-semibold text-brand hover:bg-accent"
			>
				Clear all
			</button>
		</div>
	);
}
