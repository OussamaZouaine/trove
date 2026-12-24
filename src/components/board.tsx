import { Link } from "@tanstack/react-router";
import { Bookmark, Link2, type LucideIcon, Play } from "lucide-react";
import { type ReactNode, useState } from "react";
import { AskBar } from "#/components/ask-bar";
import { NoMatches } from "#/components/no-matches";
import { PagedBookmarks } from "#/components/paged-bookmarks";
import { BookmarkSticker } from "#/components/stickers";
import { FilterSummary, TagFilter } from "#/components/tag-filter";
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
							<nav
								aria-label="Filter by type"
								className="flex gap-1 rounded-full bg-muted p-1"
							>
								<FilterPill
									kind={undefined}
									icon={Bookmark}
									count={stats.total}
								>
									All
								</FilterPill>
								<FilterPill kind="video" icon={Play} count={stats.videos}>
									Videos
								</FilterPill>
								<FilterPill kind="link" icon={Link2} count={stats.links}>
									Links
								</FilterPill>
							</nav>
						}
						tagRow={
							(tags.length > 0 || selected.length > 0) && (
								<TagFilter
									tags={tags}
									selected={selected}
									onToggle={toggleTag}
								/>
							)
						}
						summary={
							filtered && (
								<FilterSummary
									shown={firstPage.total}
									total={stats.library}
									onClear={clearFilters}
								/>
							)
						}
						empty={
							filtered ? (
								<NoMatches
									query={q}
									kind={kind}
									others={stats.total}
									hasTags={selected.length > 0}
									inCollection={collectionId !== undefined}
									onShowOthers={() =>
										setSearch((prev) => ({ ...prev, kind: undefined }))
									}
									onDropTags={() =>
										setSearch((prev) => ({ ...prev, tags: undefined }))
									}
									onClearSearch={() => setQuery("")}
								/>
							) : (
								<div className="flex flex-col items-center gap-4 py-12 text-center">
									<BookmarkSticker className="size-16 -rotate-6" />
									<p className="text-muted-foreground">{empty}</p>
								</div>
							)
						}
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
	icon: Icon,
	count,
	children,
}: {
	kind: "video" | "link" | undefined;
	icon: LucideIcon;
	// How many match the current search and tags, for this kind.
	count: number;
	children: ReactNode;
}) {
	const active =
		kind === "video"
			? "aria-[current=page]:bg-poster-butter aria-[current=page]:text-poster-ink"
			: kind === "link"
				? "aria-[current=page]:bg-poster-mint aria-[current=page]:text-poster-ink"
				: "aria-[current=page]:bg-foreground aria-[current=page]:text-background";
	return (
		<Link
			to="."
			search={(prev: BoardSearch) => {
				const { kind: _current, ...rest } = prev;
				return kind ? { ...rest, kind } : rest;
			}}
			replace
			activeOptions={{ exact: true }}
			className={`group inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full pr-2 pl-3 text-sm font-semibold text-muted-foreground transition-[color,background-color,scale] duration-210 ease-release hover:text-foreground active:scale-[0.96] sm:flex-none ${active}`}
		>
			<Icon
				aria-hidden="true"
				className="hidden size-4 transition-[rotate,scale] duration-210 sm:block motion-safe:group-hover:-rotate-12 motion-safe:group-hover:scale-110"
			/>
			{children}
			<span className="min-w-6 rounded-full bg-card px-1.5 py-0.5 text-center text-xs font-bold text-foreground tabular-nums">
				{count.toLocaleString("en-US")}
			</span>
		</Link>
	);
}
