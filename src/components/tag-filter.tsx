import { Tag as TagIcon } from "lucide-react";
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

// Sentinel for "no tag filter". Command values are strings, and a real tag
// could theoretically be this word, so the NUL byte makes a collision
// impossible.
const ANY = "\u0000any";

export type TagCount = { tag: string; count: number };

// The board's tag filter: a pill that opens the same searchable Popover +
// Command pattern as the collection picker. Tags are counted by the loader
// (`getTags` in server/bookmarks.ts) and sorted by use, so the common ones are
// visible before typing; the search box narrows the rest.
//
// The selected tag lives in the URL (`?tag=design`) like the type filter and
// search text, so refresh, Back and shared links all work. `onChange` receives
// `undefined` for "Any tag".
export function TagFilter({
	tags,
	value,
	onChange,
}: {
	tags: TagCount[];
	value?: string;
	onChange: (tag: string | undefined) => void;
}) {
	const [open, setOpen] = useState(false);

	function choose(tag: string | undefined) {
		setOpen(false);
		onChange(tag);
	}

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				render={
					<Button
						type="button"
						variant="outline"
						// Matches the type filter pills next to it; the active state uses
						// the same filled look so the toolbar reads as one control group.
						className={`h-11 rounded-full px-4 font-semibold ${
							value
								? "border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background"
								: "text-muted-foreground"
						}`}
						aria-label={value ? `Filter by tag: ${value}` : "Filter by tag"}
					>
						<TagIcon aria-hidden="true" />
						<span className="max-w-40 truncate">
							{value ? `#${value}` : "Tag"}
						</span>
					</Button>
				}
			/>
			<PopoverContent align="start" className="w-64 p-0">
				<Command
					onAction={(picked) => choose(picked === ANY ? undefined : picked)}
				>
					<CommandInput placeholder="Find a tag..." />
					<CommandList className="max-h-64">
						<CommandEmpty>No tag found.</CommandEmpty>
						<CommandGroup>
							{/* `data-checked` shows the generated CommandItem's check slot for
							    the active tag. */}
							<CommandItem
								value={ANY}
								keywords={["any", "all", "clear"]}
								data-checked={value ? undefined : "true"}
							>
								<span className="grow truncate">Any tag</span>
							</CommandItem>
							{tags.map((item) => (
								<CommandItem
									key={item.tag}
									value={item.tag}
									keywords={[item.tag]}
									data-checked={value === item.tag ? "true" : undefined}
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
	);
}
