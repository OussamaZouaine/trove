import { Search, X } from "lucide-react";
import { Input } from "#/components/ui/input";
import { useSearchText } from "#/hooks/use-search-text";

// The search field in a collection's toolbar. The text lives in the URL
// (`?q=figma`); see useSearchText for the typing half.
export function SearchBox({
	value,
	onSearch,
	className,
}: {
	// What the URL currently says.
	value: string;
	onSearch: (query: string) => void;
	className?: string;
}) {
	const { text, setText, clear } = useSearchText(value, onSearch);

	return (
		<div className={`relative ${className ?? ""}`}>
			<Search
				className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
				aria-hidden="true"
			/>
			<Input
				type="search"
				value={text}
				onChange={(e) => setText(e.target.value)}
				onKeyDown={(e) => {
					if (e.key === "Escape" && text) clear();
				}}
				placeholder="Search..."
				aria-label="Search bookmarks by title, site, summary or tag"
				maxLength={100}
				autoComplete="off"
				// `pl-9` makes room for the icon, `pr-9` for the clear button. The
				// `appearance-none` classes hide the browser's own "x" in search inputs
				// so only ours shows.
				className="h-11 [appearance:none] rounded-full pr-9 pl-9 [&::-webkit-search-cancel-button]:appearance-none"
			/>
			{text && (
				<button
					type="button"
					onClick={clear}
					aria-label="Clear search"
					className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
				>
					<X className="size-4" aria-hidden="true" />
				</button>
			)}
		</div>
	);
}
