import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { AskBar } from "#/components/ask-bar";
import { PagedBookmarks } from "#/components/paged-bookmarks";
import {
	type ActiveFilter,
	ActiveFilters,
	TagFilter,
} from "#/components/tag-filter";
import type { BoardSearch } from "#/lib/board-search";
import type {
	getBookmarkStats,
	getBookmarks,
	getTags,
} from "#/server/bookmarks";

// The ask field, type pills, tag chips and wall. The home page and a
// collection's page are the same board; only `collectionId` differs.
export function Board({
	firstPage,
	tags,
	stats,
	search,
	setSearch,
	collectionId,
	heading,
	emptyBoard,
	empty,
}: {
	firstPage: Awaited<ReturnType<typeof getBookmarks>>;
	tags: Awaited<ReturnType<typeof getTags>>;
	stats: Awaited<ReturnType<typeof getBookmarkStats>>;
	search: BoardSearch;
	// Replaces the history entry, so Back doesn't step through filters.
	setSearch: (update: (prev: BoardSearch) => BoardSearch) => void;
	collectionId?: number;
	// The page's h1, above the field.
	heading: ReactNode;
	// Shown instead of the toolbar when there is nothing at all to filter.
	emptyBoard?: ReactNode;
	// The message under the toolbar when nothing is saved here yet.
	empty: string;
}) {
	const { kind, q = "", tags: picked, view = "grid" } = search;
	const selected = picked ?? [];
	const filtered = Boolean(kind || q || selected.length);
	const isEmpty = !filtered && firstPage.total === 0;

	function toggleTag(tag: string) {
		// Built from `prev`, not `selected`: the rendered value lags until the
		// loader finishes, so a second quick click would drop the first.
		setSearch((prev) => {
			const current = prev.tags ?? [];
			const next = current.includes(tag)
				? current.filter((t) => t !== tag)
				: // Keeps within the schema's limit of 10.
					[...current, tag].slice(-10);
			// `undefined` removes the param, so no tags leaves a clean URL.
			return { ...prev, tags: next.length ? next : undefined };
		});
	}
	// Remounts the ask bar on "Clear all": text still waiting on its debounce
	// would otherwise be applied right after clearing.
	const [searchKey, setSearchKey] = useState(0);
	function clearFilters() {
		setSearchKey((key) => key + 1);
		setSearch((prev) => ({ view: prev.view }));
	}
	function setQuery(next: string) {
		setSearch((prev) => ({ ...prev, q: next || undefined }));
	}

	const active: ActiveFilter[] = [];
	if (kind) {
		const label = kind === "video" ? "Videos" : "Links";
		active.push({
			key: "kind",
			label,
			name: label,
			onRemove: () => setSearch((prev) => ({ ...prev, kind: undefined })),
		});
	}
	if (q) {
		active.push({
			key: "q",
			label: `"${q}"`,
			name: `search for ${q}`,
			onRemove: () => setQuery(""),
		});
	}
	for (const tag of selected) {
		active.push({
			key: `tag:${tag}`,
			label: `#${tag}`,
			name: `tag ${tag}`,
			onRemove: () => toggleTag(tag),
		});
	}

	return (
		<div className="flex flex-col gap-6 lg:gap-8">
			<header className="flex flex-col gap-4">
				{heading}
				<AskBar
					key={searchKey}
					value={q}
					onSearch={setQuery}
					collectionId={collectionId}
				/>
			</header>

			{isEmpty && emptyBoard ? (
				emptyBoard
			) : (
				<section className="flex flex-col gap-4">
					<PagedBookmarks
						firstPage={firstPage}
						filter={{
							collectionId,
							kind,
							q: q || undefined,
							tags: picked,
						}}
						view={view}
						onViewChange={(next) =>
							setSearch((prev) => ({ ...prev, view: next }))
						}
						filters={
							<nav aria-label="Filter by type" className="flex gap-1">
								<FilterPill kind={undefined} count={stats.total}>
									All
								</FilterPill>
								<FilterPill kind="video" count={stats.videos}>
									Videos
								</FilterPill>
								<FilterPill kind="link" count={stats.links}>
									Links
								</FilterPill>
							</nav>
						}
						below={
							<>
								{(tags.length > 0 || selected.length > 0) && (
									<TagFilter
										tags={tags}
										selected={selected}
										onToggle={toggleTag}
									/>
								)}
								{filtered && (
									<ActiveFilters
										shown={firstPage.total}
										total={stats.library}
										filters={active}
										onClear={clearFilters}
									/>
								)}
							</>
						}
						empty={filtered ? "No bookmarks match these filters." : empty}
					/>
				</section>
			)}
		</div>
	);
}

// One filter button. It is a real link to a URL with a `kind` search param, so
// it works with the back button, can be opened in a new tab, and needs no click
// handler. `to="."` is the current page, and the `search` updater keeps the
// other params.
// CONCEPT: `Link` marks the link that matches the current URL with
// `aria-current="page"`. With `exact`, the search params must match too, so
// "All" is not highlighted while a filter is on. That only works if the link's
// own search has NO `kind` key at all for "All", which is why the updater drops
// it instead of setting it to undefined.
function FilterPill({
	kind,
	count,
	children,
}: {
	kind: "video" | "link" | undefined;
	// How many match the current search and tags, for this kind.
	count: number;
	children: ReactNode;
}) {
	return (
		<Link
			to="."
			search={(prev: BoardSearch) => {
				const { kind: _current, ...rest } = prev;
				return kind ? { ...rest, kind } : rest;
			}}
			replace
			activeOptions={{ exact: true }}
			className="inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-muted-foreground transition-[color,background-color,scale] duration-210 ease-release hover:bg-accent hover:text-accent-foreground active:scale-[0.96] aria-[current=page]:bg-foreground aria-[current=page]:text-background"
		>
			{children}
			<span className="text-xs font-medium tabular-nums opacity-70">
				{count.toLocaleString("en-US")}
			</span>
		</Link>
	);
}
