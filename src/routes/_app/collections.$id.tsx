import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { PagedBookmarks } from "#/components/paged-bookmarks";
import { RenameCollection } from "#/components/rename-collection";
import { SearchBox } from "#/components/search-box";
import { getBookmarks } from "#/server/bookmarks";
import { getCollection } from "#/server/collections";

// CONCEPT: dynamic route segment. The `$id` in the file name `collections.$id.tsx`
// becomes the URL `/collections/5`, and `params.id` holds "5" (always a string).
// Next.js equivalent: `app/collections/[id]/page.tsx`. The dot in the file name
// is the same as a slash; it is a sibling of `collections.index.tsx`, not a
// child, so it needs no <Outlet />.
export const Route = createFileRoute("/_app/collections/$id")({
	// The layout and the search text live in the URL here (see the board route
	// for why).
	validateSearch: z.object({
		view: z.enum(["grid", "list"]).optional().catch(undefined),
		q: z.string().max(100).optional().catch(undefined),
	}),
	// The search text changes which bookmarks are loaded, so the loader must
	// re-run when it changes; the layout (`view`) does not, so it is left out.
	loaderDeps: ({ search }) => ({ q: search.q }),
	loader: async ({ params, deps }) => {
		// Params come from the URL, so treat them as untrusted: junk like
		// `/collections/abc` becomes a plain "not found" instead of a server error.
		const id = Number(params.id);
		if (!Number.isInteger(id) || id <= 0) throw notFound();

		// Both queries are independent, so run them at the same time.
		const [collection, firstPage] = await Promise.all([
			getCollection({ data: { id } }),
			getBookmarks({ data: { collectionId: id, q: deps.q } }),
		]);
		// CONCEPT: `notFound()` makes the router render its not-found UI (a 404),
		// like `notFound()` from next/navigation.
		if (!collection) throw notFound();
		return { collection, firstPage };
	},
	component: CollectionPage,
});

function CollectionPage() {
	const { collection, firstPage } = Route.useLoaderData();
	const { view = "grid", q = "" } = Route.useSearch();
	const navigate = Route.useNavigate();

	return (
		<div className="flex flex-col gap-8">
			<header className="flex flex-col gap-3">
				<Link
					to="/collections"
					className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
				>
					<ArrowLeft className="size-4" aria-hidden="true" />
					All collections
				</Link>
				<div className="flex flex-col gap-1.5">
					<RenameCollection id={collection.id} name={collection.name} />
					<p className="text-sm text-muted-foreground">
						{firstPage.total === 1
							? "1 bookmark"
							: `${firstPage.total.toLocaleString("en-US")} bookmarks`}
					</p>
				</div>
			</header>
			<PagedBookmarks
				firstPage={firstPage}
				filter={{ collectionId: collection.id, q: q || undefined }}
				search={
					<SearchBox
						value={q}
						onSearch={(next) =>
							navigate({
								search: (prev) => ({ ...prev, q: next || undefined }),
								replace: true,
							})
						}
					/>
				}
				view={view}
				onViewChange={(next) =>
					navigate({ search: { view: next }, replace: true })
				}
				empty="Nothing here yet. Use the folder button on any bookmark to add it."
			/>
		</div>
	);
}
