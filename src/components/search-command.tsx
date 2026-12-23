import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Folder, Globe, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
	Command,
	CommandDialog,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "#/components/ui/command";
import { getDomain } from "#/lib/domain";
import { searchBookmarks } from "#/server/bookmarks";

// One row returned by `searchBookmarks`.
type QuickResult = Awaited<ReturnType<typeof searchBookmarks>>["items"][number];

// Where the query is in its lifecycle: loading covers both the debounce wait
// and the network call, so the list never shows matches for an older query.
type SearchStatus = "idle" | "loading" | "error";

// The quick-search palette: `Cmd/Ctrl + K` from any page, or the sidebar's
// Search row. It is the global counterpart to the board's inline filter pill:
// the pill narrows the grid in the URL, while this searches the WHOLE library
// through the server, so it can jump to a bookmark that isn't on the loaded
// page or collection at all.
//
// Built on the same UI SDK Command primitive as the tag filter and collection
// picker (wrapped in `ui/command.tsx`), with the dialog on top. Two differences
// from the shadcn/cmdk examples:
//  - a command runs through the root's `onAction(value)`, not per-item
//    `onSelect`; values are namespaced strings (`bookmark:12`) so bookmarks and
//    collections can share one handler;
//  - the server has already filtered and capped the results, so `filter={false}`
//    stops Command from filtering them a second time. Collections are filtered
//    here in JS because they come from the layout loader, not the server call.
export function SearchCommand({
	open,
	onOpenChange,
	collections,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	// Collection names from the `_app` layout loader, shared with the sidebar.
	collections: { id: number; name: string }[];
}) {
	const navigate = useNavigate();
	const search = useServerFn(searchBookmarks);

	const [query, setQuery] = useState("");
	const trimmed = query.trim();
	// Results remember which query produced them. If that isn't the query in the
	// box right now, they are stale and hidden while the next call runs.
	const [results, setResults] = useState<{
		q: string | null;
		items: QuickResult[];
	}>({ q: null, items: [] });
	const [status, setStatus] = useState<SearchStatus>("idle");
	// Every new request (and closing) bumps this; a reply with an older id is
	// dropped, so slow responses can't overwrite newer results.
	const requestId = useRef(0);

	// Close resets the palette so it opens clean next time. The counter bump
	// also ignores a request that was still in flight when it closed.
	useEffect(() => {
		if (open) return;
		requestId.current += 1;
		setQuery("");
		setResults({ q: null, items: [] });
		setStatus("idle");
	}, [open]);

	// CONCEPT: querying a server function from an effect. `useServerFn` hands
	// back a callable that looks like a normal async function in the browser
	// but runs on the server (a POST/GET to its generated endpoint). The empty
	// query (just opened, or cleared) loads at once; typed text waits 250ms
	// after the last key so a word is one request, not one per letter.
	useEffect(() => {
		if (!open) return;
		const q = trimmed;
		const id = ++requestId.current;
		setStatus("loading");
		const timer = setTimeout(
			async () => {
				try {
					const data = await search({ data: { q: q || undefined } });
					if (id !== requestId.current) return;
					setResults({ q, items: data.items });
					setStatus("idle");
				} catch {
					if (id !== requestId.current) return;
					setResults({ q, items: [] });
					setStatus("error");
				}
			},
			q === "" ? 0 : 250,
		);
		// Typing again cancels the pending call: only the pause counts.
		return () => clearTimeout(timer);
	}, [open, trimmed, search]);

	// Global shortcut: `Cmd + K` on Apple platforms, `Ctrl + K` elsewhere.
	// Toggles closed while open; does not stack on top of another modal (the
	// same guard single-key shortcuts use in hooks/use-shortcut.ts).
	useEffect(() => {
		function handleKeyDown(event: KeyboardEvent) {
			if (event.defaultPrevented || event.repeat || event.isComposing) return;
			if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) {
				return;
			}
			if (event.key.toLowerCase() !== "k") return;
			if (open) {
				event.preventDefault();
				onOpenChange(false);
				return;
			}
			if (document.querySelector('[role="dialog"], [role="alertdialog"]')) {
				return;
			}
			event.preventDefault();
			onOpenChange(true);
		}

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [open, onOpenChange]);

	const loading = status === "loading" || results.q !== trimmed;
	const bookmarks = results.q === trimmed ? results.items : [];
	const needle = trimmed.toLowerCase();
	const matchingCollections = needle
		? collections.filter((c) => c.name.toLowerCase().includes(needle))
		: collections;

	function handleAction(value: string) {
		const separator = value.indexOf(":");
		const kind = value.slice(0, separator);
		const id = Number(value.slice(separator + 1));

		if (kind === "bookmark") {
			const bookmark = bookmarks.find((item) => item.id === id);
			if (!bookmark) return;
			onOpenChange(false);
			// Same as clicking a card: opens in a new tab, with no access back to
			// this page (`noopener`) and no referrer sent along.
			window.open(bookmark.url, "_blank", "noopener,noreferrer");
			return;
		}

		if (kind === "collection") {
			const collection = matchingCollections.find((c) => c.id === id);
			if (!collection) return;
			onOpenChange(false);
			// CONCEPT: programmatic navigation with typed route params.
			void navigate({
				to: "/collections/$id",
				params: { id: String(collection.id) },
			});
		}
	}

	return (
		<CommandDialog
			open={open}
			onOpenChange={onOpenChange}
			title="Search Trove"
			description="Search your saved bookmarks and jump to a collection."
			className="top-1/4 sm:max-w-2xl"
		>
			{/* UI SDK Command spends Escape on clearing the query (or going back a
			    page) before the dialog sees it, so the first press would only empty
			    the box. The palette has one level: catch Escape on the way down and
			    close in one press, like every other dialog. */}
			<div
				className="contents"
				onKeyDownCapture={(event) => {
					if (event.key !== "Escape") return;
					event.preventDefault();
					event.stopPropagation();
					onOpenChange(false);
				}}
			>
				{/* `filter={false}`: both lists are already narrowed to what matches. */}
				<Command
					filter={false}
					query={query}
					onQueryChange={setQuery}
					onAction={(value) => handleAction(value)}
					status={status}
					className="gap-1 p-2"
				>
					<CommandInput
						placeholder="Search title, site, summary or tag..."
						aria-label="Search bookmarks"
						autoFocus
					/>
					<CommandList className="max-h-[min(50vh,26rem)] px-0.5 pb-1">
						<CommandEmpty className="py-10">
							{status === "error"
								? "Couldn't search bookmarks. Check your connection and try again."
								: loading
									? "Searching..."
									: trimmed
										? `No bookmarks match "${trimmed}".`
										: "No bookmarks saved yet."}
						</CommandEmpty>
						{bookmarks.length > 0 && (
							<CommandGroup
								heading={trimmed ? "Bookmarks" : "Recently saved"}
								className="p-1.5"
							>
								{bookmarks.map((bookmark) => (
									<CommandItem
										key={bookmark.id}
										value={`bookmark:${bookmark.id}`}
										className="min-h-9 px-2.5 py-2"
									>
										{bookmark.kind === "youtube" ? (
											<Play
												className="text-muted-foreground"
												aria-hidden="true"
											/>
										) : (
											<Globe
												className="text-muted-foreground"
												aria-hidden="true"
											/>
										)}
										<span className="min-w-0 flex-1 truncate">
											{bookmark.title || bookmark.url}
										</span>
										<span className="hidden max-w-36 shrink-0 truncate text-xs text-muted-foreground sm:inline">
											{getDomain(bookmark.url)}
										</span>
									</CommandItem>
								))}
							</CommandGroup>
						)}
						{matchingCollections.length > 0 && (
							<CommandGroup heading="Collections" className="p-1.5">
								{matchingCollections.map((collection) => (
									<CommandItem
										key={collection.id}
										value={`collection:${collection.id}`}
										className="min-h-9 px-2.5 py-2"
									>
										<Folder
											className="text-muted-foreground"
											aria-hidden="true"
										/>
										<span className="min-w-0 flex-1 truncate">
											{collection.name}
										</span>
									</CommandItem>
								))}
							</CommandGroup>
						)}
					</CommandList>
				</Command>
			</div>
		</CommandDialog>
	);
}
