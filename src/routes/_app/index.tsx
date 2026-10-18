import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { type FormEvent, useState } from "react";
import { z } from "zod";
import { EmptyBoard } from "#/components/empty-board";
import { PagedBookmarks } from "#/components/paged-bookmarks";
import { SearchBox } from "#/components/search-box";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { addBookmark, getBookmarks } from "#/server/bookmarks";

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
});

// CONCEPT: `loaderDeps` tells the router which search params the loader reads.
// When `kind` changes the loader re-runs (and its result is cached per value);
// without it the loader would not know the filter changed. The loader receives
// the deps as `deps`, because loaders can't read the URL directly.
export const Route = createFileRoute("/_app/")({
	validateSearch: searchSchema,
	loaderDeps: ({ search }) => ({ kind: search.kind, q: search.q }),
	// Only the FIRST page is loaded here (and server-rendered). Later pages are
	// fetched on demand by the "Load more" button.
	loader: ({ deps }) => getBookmarks({ data: { kind: deps.kind, q: deps.q } }),
	component: Home,
});

function Home() {
	const firstPage = Route.useLoaderData();
	// CONCEPT: `Route.useSearch()` returns the validated search params, fully typed.
	const { kind, q = "", view = "grid" } = Route.useSearch();
	// CONCEPT: `Route.useNavigate()` is `useNavigate` already bound to this route,
	// so `search` is type-checked against `searchSchema`. A function updater gets
	// the current params, so changing `view` keeps `kind`. `replace` swaps the
	// history entry instead of adding one, so Back doesn't step through layouts.
	const navigate = Route.useNavigate();
	const router = useRouter();

	// CONCEPT: `useServerFn` wraps a server function so it plays well with the
	// router (for example it handles redirects thrown from the server).
	const add = useServerFn(addBookmark);

	const [url, setUrl] = useState("");
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);
	// Truly empty board (not just an empty filter or a search with no matches,
	// which must keep the toolbar so it can be cleared): show the welcome state.
	const isEmpty = !kind && !q && firstPage.total === 0;

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		// Stop the browser's full-page form submit; we call the server function.
		event.preventDefault();
		setError("");
		setSaving(true);
		try {
			await add({ data: { url } });
			setUrl("");
			// CONCEPT: `invalidate()` marks loader data stale and re-runs the
			// loaders, so the list refreshes. Same idea as `router.refresh()` or
			// `revalidatePath` in Next.js.
			await router.invalidate();
		} catch (e) {
			// Validation errors thrown on the server arrive here as errors.
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setSaving(false);
		}
	}

	// The page shell (sidebar, <main>, padding) comes from the `_app` layout
	// route, so this component only renders the page's own content.
	return (
		<div className="flex flex-col gap-8">
			<header className="flex flex-col gap-1.5">
				<h1 className="text-3xl font-semibold tracking-tight">
					Everything you saved
				</h1>
				<p className="text-sm text-muted-foreground">
					{firstPage.total === 1
						? "1 bookmark"
						: `${firstPage.total.toLocaleString("en-US")} bookmarks`}
					{" · "}close the tab, keep the find.
				</p>
			</header>

			{/* Add panel: a tinted surface instead of a bare form, so the main
			    action of the app is the first thing the eye lands on. */}
			<section className="flex flex-col gap-4 rounded-2xl bg-brand-soft p-6">
				<div className="flex flex-col gap-1">
					<h2 className="text-base font-semibold tracking-tight">
						Save something new
					</h2>
					<p className="text-sm text-muted-foreground">
						Paste any link. Videos get a player, pages get a preview.
					</p>
				</div>
				<form onSubmit={handleSubmit} className="flex max-w-2xl gap-2">
					<Input
						value={url}
						onChange={(e) => setUrl(e.target.value)}
						placeholder="Paste a link to save..."
						aria-label="URL to save"
						className="h-11 bg-background"
					/>
					<Button type="submit" disabled={saving} className="h-11 px-5">
						{saving ? "Saving..." : "Add"}
					</Button>
				</form>
				{/* role="alert" makes screen readers announce the error when it appears */}
				{error && (
					<p
						role="alert"
						className="-mt-2 text-sm font-medium text-destructive"
					>
						{error}
					</p>
				)}
			</section>

			{isEmpty ? (
				<EmptyBoard />
			) : (
				<section className="flex flex-col gap-4">
					<PagedBookmarks
						firstPage={firstPage}
						filter={{ kind, q: q || undefined }}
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
							<nav aria-label="Filter by type" className="flex gap-2">
								<FilterPill kind={undefined}>All</FilterPill>
								<FilterPill kind="video">Videos</FilterPill>
								<FilterPill kind="link">Links</FilterPill>
							</nav>
						}
						empty={
							q
								? `No bookmarks match "${q}".`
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
