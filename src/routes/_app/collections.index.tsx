import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { DeleteCollectionButton } from "#/components/delete-collection-button";
import { NewCollectionDialog } from "#/components/new-collection-dialog";
import { getCollections } from "#/server/collections";

// CONCEPT: this route has a loader (like the board) but no search params. The
// loader's result type flows into `Route.useLoaderData()` automatically.
export const Route = createFileRoute("/_app/collections/")({
	loader: () => getCollections(),
	component: CollectionsPage,
});

type Collection = Awaited<ReturnType<typeof getCollections>>[number];

function CollectionsPage() {
	const collections = Route.useLoaderData();
	return (
		<div className="flex flex-col gap-8">
			<header className="flex flex-col gap-1.5">
				<h1 className="text-3xl font-semibold tracking-tight">Collections</h1>
				<p className="text-sm text-muted-foreground">
					Group related bookmarks so you can find a whole topic at once.
				</p>
			</header>

			<ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
				{collections.map((collection) => (
					<li key={collection.id}>
						<CollectionCard collection={collection} />
					</li>
				))}
				<li>
					<NewCollectionTile />
				</li>
			</ul>
		</div>
	);
}

function CollectionCard({ collection }: { collection: Collection }) {
	const { covers } = collection;
	return (
		// Wrapper is `relative` so the delete control can sit over the cover's
		// corner (a sibling, not a child of the card, like on bookmark cards).
		<div className="relative">
			{/* The whole card is a link to the collection's page. */}
			<Link
				to="/collections/$id"
				params={{ id: String(collection.id) }}
				className="block overflow-hidden rounded-2xl border bg-card transition-colors hover:border-brand/40"
			>
				{/* Cover mosaic: a 3x2 grid where the first image takes the left two
				    columns and both rows, and the next two stack on the right. Missing
				    images leave a neutral tile, so the shape never changes. */}
				<div className="grid h-40 grid-cols-3 grid-rows-2 gap-px bg-border">
					{[0, 1, 2].map((slot) => (
						<div
							key={slot}
							className={`overflow-hidden bg-muted ${slot === 0 ? "col-span-2 row-span-2" : ""}`}
						>
							{covers[slot] && (
								<img
									src={covers[slot]}
									alt=""
									className="size-full object-cover"
									loading="lazy"
									referrerPolicy="no-referrer"
								/>
							)}
						</div>
					))}
				</div>
				<div className="flex flex-col gap-0.5 p-4">
					<h2 className="truncate text-base font-semibold tracking-tight">
						{collection.name}
					</h2>
					<p className="text-xs font-medium text-muted-foreground">
						{collection.count === 1
							? "1 bookmark"
							: `${collection.count} bookmarks`}
					</p>
				</div>
			</Link>
			<div className="absolute top-2 right-2">
				<DeleteCollectionButton
					id={collection.id}
					name={collection.name}
					count={collection.count}
				/>
			</div>
		</div>
	);
}

// The dashed tile at the end of the grid: a button at rest, a small form once
// the user starts creating.
function NewCollectionTile() {
	return (
		// The tile is just another way to open the same "New collection" dialog
		// the header button opens.
		<NewCollectionDialog>
			<button
				type="button"
				className="flex h-full min-h-56 w-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed bg-muted/50 p-6 text-center transition-colors hover:border-brand/50 hover:bg-brand-soft"
			>
				<span className="flex size-10 items-center justify-center rounded-full bg-brand-soft text-brand">
					<Plus className="size-5" aria-hidden="true" />
				</span>
				<span className="text-sm font-semibold">New collection</span>
				<span className="text-xs text-muted-foreground">
					Start with a name, add links later
				</span>
			</button>
		</NewCollectionDialog>
	);
}
