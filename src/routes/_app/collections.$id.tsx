import { createFileRoute, notFound } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { Board } from "#/components/board";
import { EditCollectionDialog } from "#/components/collection-dialog";
import { EmptyState, FolderScene } from "#/components/scenes";
import { FolderSticker } from "#/components/stickers";
import { Button } from "#/components/ui/button";
import { boardSearchSchema } from "#/lib/board-search";
import { getBookmarkStats, getBookmarks, getTags } from "#/server/bookmarks";
import { getCollection } from "#/server/collections";

// CONCEPT: dynamic route segment. The `$id` in the file name `collections.$id.tsx`
// becomes the URL `/collections/5`, and `params.id` holds "5" (always a string).
// Next.js equivalent: `app/collections/[id]/page.tsx`. The dot in the file name
// is the same as a slash; it is a sibling of `collections.index.tsx`, not a
// child, so it needs no <Outlet />.
export const Route = createFileRoute("/_app/collections/$id")({
	// The same URL params as the home page: it is the same board.
	validateSearch: boardSearchSchema,
	loaderDeps: ({ search }) => ({
		kind: search.kind,
		q: search.q,
		tags: search.tags,
	}),
	loader: async ({ params, deps }) => {
		// Params come from the URL, so treat them as untrusted: junk like
		// `/collections/abc` becomes a plain "not found" instead of a server error.
		const id = Number(params.id);
		if (!Number.isInteger(id) || id <= 0) throw notFound();

		// The queries are independent, so run them at the same time.
		const [collection, firstPage, tags, stats] = await Promise.all([
			getCollection({ data: { id } }),
			getBookmarks({ data: { ...deps, collectionId: id } }),
			getTags({ data: { ...deps, collectionId: id } }),
			getBookmarkStats({
				data: { q: deps.q, tags: deps.tags, collectionId: id },
			}),
		]);
		// CONCEPT: `notFound()` makes the router render its not-found UI (a 404),
		// like `notFound()` from next/navigation.
		if (!collection) throw notFound();
		return { collection, firstPage, tags, stats };
	},
	component: CollectionPage,
});

function CollectionPage() {
	const { collection, firstPage, tags, stats } = Route.useLoaderData();
	const search = Route.useSearch();
	const navigate = Route.useNavigate();

	return (
		<Board
			// A new collection gets a fresh field and selection.
			key={collection.id}
			collectionId={collection.id}
			firstPage={firstPage}
			tags={tags}
			stats={stats}
			search={search}
			setSearch={(update) => navigate({ search: update, replace: true })}
			heading={
				<div className="flex min-w-0 items-center gap-3">
					<FolderSticker
						color={collection.color}
						tone={collection.id}
						className="size-14 shrink-0 -rotate-6 sm:size-16"
					/>
					<div className="flex min-w-0 flex-col">
						<h1 className="line-clamp-2 font-display text-2xl leading-tight font-black tracking-tight break-words sm:text-4xl">
							{collection.name}
						</h1>
						<p className="text-sm font-medium text-muted-foreground">
							{stats.library === 1
								? "1 bookmark"
								: `${stats.library.toLocaleString("en-US")} bookmarks`}
						</p>
					</div>
					<EditCollectionDialog collection={collection}>
						<Button
							type="button"
							variant="ghost"
							size="icon-lg"
							className="shrink-0 rounded-full"
							aria-label="Edit name and colour"
							title="Edit name and colour"
						>
							<Pencil aria-hidden="true" />
						</Button>
					</EditCollectionDialog>
				</div>
			}
			emptyBoard={
				<EmptyState
					scene={<FolderScene color={collection.color} tone={collection.id} />}
					title="This folder is empty"
					text="Paste a link above, or move a bookmark here from its ⋯ menu."
				/>
			}
		/>
	);
}
