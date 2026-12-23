import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AddBookmarkForm } from "#/components/add-bookmark-form";
import { EmptyBoard } from "#/components/empty-board";
import { PagedBookmarks } from "#/components/paged-bookmarks";
import { SearchBox } from "#/components/search-box";
import {
	type ActiveFilter,
	ActiveFilters,
	TagFilter,
} from "#/components/tag-filter";
import { getBookmarkStats, getBookmarks, getTags } from "#/server/bookmarks";

// CONCEPT: route loader. It runs before the route renders: on the server for
// the first page load (SSR), then in the browser on client-side navigations.
// It replaces fetching in a Next.js server component or `getServerSideProps`.
// The result is read in the component with `Route.useLoaderData()`.
//
// CONCEPT: validated search params. The filter lives in the URL (`/?kind=video`)
// instead of in React state, so it survives a refresh, can be bookmarked or
// shared, and works with the back button. `validateSearch` parses and types it;
// `.catch(undefined)` turns junk such as `?kind=banana` into "no filter" instead
// of an error page. Next.js equivalent: `useSearchParams`, but typed and validated.
//
// The layout (`?view=list`) is a search param too, for the same reasons. It
// is deliberately NOT in `loaderDeps` below: switching layout changes only how
// the same rows are drawn, so the loader must not run (or hit the database)
// again.
const searchSchema = z.object({
	kind: z.enum(["video", "link"]).optional().catch(undefined),
	view: z.enum(["grid", "list"]).optional().catch(undefined),
	// Search text. Capped like the server's own limit.
	q: z.string().max(100).optional().catch(undefined),
	// AI tags picked in the tag row (a bookmark must have all). A loader dep
	// below; `view` stays out because it only changes the drawing.
	tags: z
		.array(z.string().toLowerCase().max(30))
		.max(10)
		.optional()
		.catch(undefined),
});

// CONCEPT: `loaderDeps` tells the router which search params the loader reads.
// When `kind`, `q` or `tags` changes the loader re-runs (and its result is cached
// per value); without it the loader would not know the filter changed. The
// loader receives the deps as `deps`, because loaders can't read the URL directly.
export const Route = createFileRoute("/_app/")({
	validateSearch: searchSchema,
	loaderDeps: ({ search }) => ({
		kind: search.kind,
		q: search.q,
		tags: search.tags,
	}),
	// Only the FIRST page is loaded here (and server-rendered). Later pages are
	// fetched on demand by the "Load more" button. The counts on the type pills
	// and tag chips follow the same filters.
	loader: async ({ deps }) => {
		const [firstPage, tags, stats] = await Promise.all([
			getBookmarks({ data: deps }),
			getTags({ data: deps }),
			getBookmarkStats({ data: { q: deps.q, tags: deps.tags } }),
		]);
		return { firstPage, tags, stats };
	},
	component: Home,
});

function Home() {
	const { firstPage, tags, stats } = Route.useLoaderData();
	// CONCEPT: `Route.useSearch()` returns the validated search params, fully typed.
	const { kind, q = "", tags: picked, view = "grid" } = Route.useSearch();
	// CONCEPT: `Route.useNavigate()` is `useNavigate` already bound to this route,
	// so `search` is type-checked against `searchSchema`. A function updater gets
	// the current params, so changing `view` keeps `kind`. `replace` swaps the
	// history entry instead of adding one, so Back doesn't step through layouts.
	const navigate = Route.useNavigate();
	// Truly empty board (not just an empty filter or a search with no matches,
	// which must keep the toolbar so it can be cleared): show the welcome state.
	const selected = picked ?? [];
	const filtered = Boolean(kind || q || selected.length);
	const isEmpty = !filtered && firstPage.total === 0;

	function toggleTag(tag: string) {
		navigate({
			// Built from `prev`, not `selected`: the rendered value lags until the
			// loader finishes, so a second quick click would drop the first.
			search: (prev) => {
				const tags = prev.tags ?? [];
				const next = tags.includes(tag)
					? tags.filter((t) => t !== tag)
					: // Keeps within the schema's limit of 10.
						[...tags, tag].slice(-10);
				// `undefined` removes the param, so no tags leaves a clean URL.
				return { ...prev, tags: next.length ? next : undefined };
			},
			replace: true,
		});
	}
	// Remounts the search box on "Clear all": text still waiting on its debounce
	// would otherwise be applied right after clearing.
	const [searchKey, setSearchKey] = useState(0);
	function clearFilters() {
		setSearchKey((key) => key + 1);
		navigate({ search: (prev) => ({ view: prev.view }), replace: true });
	}
	function setQuery(next: string) {
		navigate({
			// `undefined` removes the param, so a cleared box leaves a clean URL.
			search: (prev) => ({ ...prev, q: next || undefined }),
			replace: true,
		});
	}

	const active: ActiveFilter[] = [];
	if (kind) {
		const label = kind === "video" ? "Videos" : "Links";
		active.push({
			key: "kind",
			label,
			name: label,
			onRemove: () =>
				navigate({
					search: (prev) => ({ ...prev, kind: undefined }),
					replace: true,
				}),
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

	// The page shell (sidebar, <main>, padding) comes from the `_app` layout
	// route, so this component only renders the page's own content.
	return (
		<div className="flex flex-col gap-6 lg:gap-8">
			{/* Title and paste box share one short row on desktop, so the first card
			    is high up: this page is opened to find things. */}
			<header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
				<h1 className="font-display text-3xl font-black tracking-tight text-balance">
					Everything you saved
				</h1>
				<div className="w-full lg:max-w-xl">
					<AddBookmarkForm inputClassName="bg-card shadow-(--card-shadow)" />
				</div>
			</header>

			{isEmpty ? (
				<EmptyBoard />
			) : (
				<section className="flex flex-col gap-4">
					<PagedBookmarks
						firstPage={firstPage}
						filter={{ kind, q: q || undefined, tags: picked }}
						view={view}
						onViewChange={(next) =>
							navigate({
								search: (prev) => ({ ...prev, view: next }),
								replace: true,
							})
						}
						search={<SearchBox key={searchKey} value={q} onSearch={setQuery} />}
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
						empty={
							filtered
								? "No bookmarks match these filters."
								: "Nothing saved yet. Paste a link above to get started."
						}
					/>
				</section>
			)}
		</div>
	);
}

// One filter button. It is a real link to a URL with a `kind` search param, so
// it works with the back button, can be opened in a new tab, and needs no click
// handler. The `search` updater keeps the other params (the `view` layout), and
// `replace` avoids a history entry per click.
// CONCEPT: `Link` marks the link that matches the current URL with
// `aria-current="page"` (and `data-status="active"`). With `exact`, the search
// params must match too, so "All" is not highlighted while a filter is on. That
// only works if the link's own search has NO `kind` key at all for "All", which
// is why the updater below drops it instead of setting it to undefined. We style
// the attribute with Tailwind's aria variant; `activeProps` with extra classes
// would not work: both class sets would apply and the one defined later in the
// CSS wins, not the one written later in the string.
function FilterPill({
	kind,
	count,
	children,
}: {
	kind: "video" | "link" | undefined;
	// How many match the current search and tags, for this kind.
	count: number;
	children: React.ReactNode;
}) {
	return (
		<Link
			to="/"
			search={(prev) => {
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
