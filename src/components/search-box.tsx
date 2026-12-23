import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Input } from "#/components/ui/input";

// The search field in the board toolbar. The search text lives in the URL
// (`?q=figma`), like the type filter and the layout, so it survives a refresh,
// can be shared, and works with the back button. This component is the typing
// half: it keeps what you type in local state, waits until you pause, then
// reports it (`onSearch`) so the route can put it in the URL, which re-runs the
// loader.
//
// Why wait (debounce): without it every keystroke would be a database query and
// a page re-render. 250ms after the last key is fast enough to feel live.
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
	const [text, setText] = useState(value);
	// The last value we reported (or adopted from the URL). It lets us tell "the
	// URL changed because WE searched" from "the URL changed on its own" (Back
	// button, a link): only the second should overwrite what is in the box.
	// Overwriting on the first would eat characters typed while the request ran.
	const lastSent = useRef(value);
	// Always call the latest `onSearch` without making it an effect dependency
	// (the parent passes a fresh function every render, which would restart the
	// timer constantly).
	const onSearchRef = useRef(onSearch);
	useEffect(() => {
		onSearchRef.current = onSearch;
	});

	useEffect(() => {
		if (value !== lastSent.current) {
			lastSent.current = value;
			setText(value);
		}
	}, [value]);

	useEffect(() => {
		const query = text.trim();
		if (query === lastSent.current) return;
		const timer = setTimeout(() => {
			lastSent.current = query;
			onSearchRef.current(query);
		}, 250);
		// Typing again cancels the pending search: only the pause counts.
		return () => clearTimeout(timer);
	}, [text]);

	function clear() {
		setText("");
		lastSent.current = "";
		onSearchRef.current("");
	}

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
