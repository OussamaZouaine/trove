import { createFileRoute } from "@tanstack/react-router";
import { Board } from "#/components/board";
import { EmptyBoard } from "#/components/empty-board";
import { boardSearchSchema } from "#/lib/board-search";
import { getBookmarkStats, getBookmarks, getTags } from "#/server/bookmarks";

// CONCEPT: route loader. It runs before the route renders: on the server for
// the first page load (SSR), then in the browser on client-side navigations.
// It replaces fetching in a Next.js server component or `getServerSideProps`.
// The result is read in the component with `Route.useLoaderData()`.
//
// CONCEPT: `loaderDeps` tells the router which search params the loader reads.
// When `kind`, `q` or `tags` changes the loader re-runs (and its result is cached
// per value). `view` stays out: it only changes how the same rows are drawn.
export const Route = createFileRoute("/_app/")({
	validateSearch: boardSearchSchema,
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
	// CONCEPT: `Route.useSearch()` returns the validated search params, fully
	// typed, and `Route.useNavigate()` is `useNavigate` bound to this route.
	const search = Route.useSearch();
	const navigate = Route.useNavigate();

	// The page shell (sidebar, <main>, padding) comes from the `_app` layout
	// route, so this component only renders the page's own content.
	return (
		<Board
			{...Route.useLoaderData()}
			search={search}
			setSearch={(update) => navigate({ search: update, replace: true })}
			// The field is the page's headline, so the h1 is for screen readers.
			heading={<h1 className="sr-only">Everything you saved</h1>}
			emptyBoard={<EmptyBoard />}
			empty="Nothing saved yet. Paste a link above to get started."
		/>
	);
}
