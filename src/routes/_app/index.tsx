import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { AddBookmarkForm } from "#/components/add-bookmark-form";
import { EmptyBoard } from "#/components/empty-board";
import { PagedBookmarks } from "#/components/paged-bookmarks";
import { SearchBox } from "#/components/search-box";
import { TagFilter } from "#/components/tag-filter";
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
	// Search text (title or site). Capped like the server's own limit.
	q: z.string().max(100).optional().catch(undefined),
	// One AI tag from the toolbar filter. It changes which rows load, so it is a
	// loader dep below; `view` stays out because it only changes the drawing.
	tag: z.string().max(30).optional().catch(undefined),
});

// CONCEPT: `loaderDeps` tells the router which search params the loader reads.
// When `kind`, `q` or `tag` changes the loader re-runs (and its result is cached
// per value); without it the loader would not know the filter changed. The
// loader receives the deps as `deps`, because loaders can't read the URL directly.
export const Route = createFileRoute("/_app/")({
	validateSearch: searchSchema,
	loaderDeps: ({ search }) => ({
		kind: search.kind,
		q: search.q,
		tag: search.tag,
	}),
	// Only the FIRST page is loaded here (and server-rendered). Later pages are
	// fetched on demand by the "Load more" button. Tag counts come from a second
	// query: they power the toolbar filter, not the rows.
	loader: async ({ deps }) => {
		const [firstPage, tags, stats] = await Promise.all([
			getBookmarks({ data: { kind: deps.kind, q: deps.q, tag: deps.tag } }),
			getTags(),
			getBookmarkStats(),
		]);
		return { firstPage, tags, stats };
	},
	component: Home,
});

function Home() {
	const { firstPage, tags, stats } = Route.useLoaderData();
	// CONCEPT: `Route.useSearch()` returns the validated search params, fully typed.
	const { kind, q = "", tag, view = "grid" } = Route.useSearch();
	// CONCEPT: `Route.useNavigate()` is `useNavigate` already bound to this route,
	// so `search` is type-checked against `searchSchema`. A function updater gets
	// the current params, so changing `view` keeps `kind`. `replace` swaps the
	// history entry instead of adding one, so Back doesn't step through layouts.
	const navigate = Route.useNavigate();
	// Truly empty board (not just an empty filter or a search with no matches,
	// which must keep the toolbar so it can be cleared): show the welcome state.
	const isEmpty = !kind && !q && !tag && firstPage.total === 0;
	const filtered = Boolean(kind || q || tag);

	// The page shell (sidebar, <main>, padding) comes from the `_app` layout
	// route, so this component only renders the page's own content.
	return (
		<div className="flex flex-col gap-6 lg:gap-8">
			<header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
				<div className="flex flex-col gap-1.5">
					<h1 className="text-3xl font-semibold tracking-tight">
						Everything you saved
					</h1>
					<p className="text-sm text-muted-foreground">
						{filtered
							? `Showing ${firstPage.total.toLocaleString("en-US")} of ${stats.total.toLocaleString("en-US")} bookmarks`
							: "Close the tab, keep the find."}
					</p>
				</div>
				{/* Library totals at a glance: a compact card on desktop, a full-width
				    three-column strip on phones. */}
				<dl className="flex w-full divide-x divide-border overflow-hidden rounded-2xl border bg-card sm:w-auto">
					<Stat label="Saved" value={stats.total} />
					<Stat label="Videos" value={stats.videos} />
					<Stat label="Links" value={stats.links} />
				</dl>
			</header>

			{/* Add panel: a tinted surface instead of a bare form, so the main
			    action of the app is the first thing the eye lands on. On desktop
			    the heading sits beside the form, so the panel fills its width. */}
			<section className="rounded-2xl bg-brand-soft p-5 sm:p-6">
				<div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.8fr)] lg:items-center lg:gap-10">
					<div className="flex flex-col gap-1">
						<h2 className="text-base font-semibold tracking-tight">
							Save something new
						</h2>
						<p className="text-sm text-muted-foreground">
							Paste any link. Videos get a player, pages get a preview.
						</p>
					</div>
					<AddBookmarkForm />
				</div>
			</section>

			{isEmpty ? (
				<EmptyBoard />
			) : (
				<section className="flex flex-col gap-4">
					<PagedBookmarks
						firstPage={firstPage}
						filter={{ kind, q: q || undefined, tag }}
						view={view}
						onViewChange={(next) =>
							navigate({
								search: (prev) => ({ ...prev, view: next }),
								replace: true,
							})
						}
						search={
							<SearchBox
								value={q}
								onSearch={(next) =>
									navigate({
										// `undefined` removes the param, so a cleared box leaves a
										// clean URL.
										search: (prev) => ({ ...prev, q: next || undefined }),
										replace: true,
									})
								}
							/>
						}
						title={
							<h2 className="text-xl font-semibold tracking-tight">
								Recently saved
							</h2>
						}
						filters={
							<div className="flex flex-wrap items-center gap-2">
								<nav aria-label="Filter by type" className="flex gap-2">
									<FilterPill kind={undefined}>All</FilterPill>
									<FilterPill kind="video">Videos</FilterPill>
									<FilterPill kind="link">Links</FilterPill>
								</nav>
								{tags.length > 0 && (
									<TagFilter
										tags={tags}
										value={tag}
										onChange={(next) =>
											navigate({
												// `undefined` removes the param, so "Any tag"
												// leaves a clean URL behind.
												search: (prev) => ({
													...prev,
													tag: next || undefined,
												}),
												replace: true,
											})
										}
									/>
								)}
							</div>
						}
						empty={
							q
								? `No bookmarks match "${q}".`
								: tag
									? `No bookmarks tagged #${tag}.`
									: kind
										? `No ${kind === "video" ? "videos" : "links"} saved yet.`
										: "Nothing saved yet. Paste a link above to get started."
						}
					/>
				</section>
			)}
		</div>
	);
}

// One number in the home header's library summary strip.
function Stat({ label, value }: { label: string; value: number }) {
	return (
		<div className="flex flex-1 flex-col gap-0.5 px-4 py-2.5 sm:flex-none sm:px-5">
			<dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
				{label}
			</dt>
			<dd className="text-lg font-semibold tracking-tight tabular-nums">
				{value.toLocaleString("en-US")}
			</dd>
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
	children,
}: {
	kind: "video" | "link" | undefined;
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
			className="inline-flex h-9 items-center rounded-full border px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground aria-[current=page]:border-foreground aria-[current=page]:bg-foreground aria-[current=page]:text-background"
		>
			{children}
		</Link>
	);
}
