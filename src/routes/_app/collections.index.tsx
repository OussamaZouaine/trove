import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import {
	EditCollectionDialog,
	NewCollectionDialog,
} from "#/components/collection-dialog";
import { DeleteCollectionButton } from "#/components/delete-collection-button";
import { BookmarkSticker } from "#/components/stickers";
import { Button } from "#/components/ui/button";
import { useBrokenImage } from "#/hooks/use-broken-image";
import { folderColor } from "#/lib/folder-colors";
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
			<header className="flex flex-col gap-1">
				<h1 className="font-display text-3xl font-black tracking-tight sm:text-5xl">
					Collections
				</h1>
				<p className="text-sm font-medium text-muted-foreground">
					Group related bookmarks so you can find a whole topic at once.
				</p>
			</header>

			<ul className="grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
				{collections.map((collection) => (
					<li key={collection.id}>
						<FolderCard collection={collection} />
					</li>
				))}
				<li>
					<NewFolderTile />
				</li>
			</ul>
		</div>
	);
}

// Where each cover picture sits in the folder, and how far it lifts on hover.
const PEEKS = [
	"left-[6%] top-8 -rotate-6 motion-safe:group-hover/folder:-translate-y-3 motion-safe:group-hover/folder:-rotate-12",
	"right-[6%] top-9 rotate-6 motion-safe:group-hover/folder:-translate-y-3 motion-safe:group-hover/folder:rotate-12",
	"left-[26%] top-6 rotate-1 motion-safe:group-hover/folder:-translate-y-4",
];

// A folder in the collection's colour, with its newest pictures sticking out.
function FolderCard({ collection }: { collection: Collection }) {
	const { front, back } = folderColor(collection.color, collection.id);
	const covers = collection.covers.slice(0, PEEKS.length);
	return (
		// The buttons are siblings of the link: a button inside a link is invalid.
		<div className="group/folder relative">
			<Link
				to="/collections/$id"
				params={{ id: String(collection.id) }}
				className="relative block h-56 rounded-[24px] transition-transform duration-300 ease-release motion-safe:active:scale-[0.98] motion-reduce:transition-none"
			>
				{/* Back of the folder, with its tab. */}
				<span
					className="absolute top-0 left-0 h-10 w-2/5 rounded-t-[20px]"
					style={{ backgroundColor: back }}
				/>
				<span
					className="absolute inset-x-0 top-5 bottom-0 rounded-[24px] rounded-tl-none"
					style={{ backgroundColor: back }}
				/>
				{covers.length === 0 ? (
					<BookmarkSticker className="absolute top-8 left-1/2 size-20 -translate-x-1/2 rotate-6 transition-transform duration-300 ease-release motion-safe:group-hover/folder:-translate-y-3 motion-reduce:transition-none" />
				) : (
					covers.map((cover, index) => (
						<CoverImage key={cover} src={cover} place={PEEKS[index]} />
					))
				)}
				<span
					className="absolute inset-x-0 bottom-0 flex h-28 flex-col justify-end rounded-[24px] p-4 text-poster-ink shadow-[0_-6px_16px_rgb(0_0_0/0.16)]"
					style={{ backgroundColor: front }}
				>
					<h2 className="line-clamp-2 font-display text-2xl leading-[1.1] font-black tracking-tight break-words">
						{collection.name}
					</h2>
					<p className="text-xs font-semibold opacity-75">
						{collection.count === 1
							? "1 bookmark"
							: `${collection.count} bookmarks`}
					</p>
				</span>
			</Link>
			{/* Up top, where they can't cover a long name. */}
			<div className="absolute top-7 right-3 flex gap-1 opacity-0 transition-opacity group-hover/folder:opacity-100 has-focus-visible:opacity-100 has-data-open:opacity-100 pointer-coarse:opacity-100 motion-reduce:transition-none">
				<EditCollectionDialog collection={collection}>
					<Button
						type="button"
						variant="secondary"
						size="icon-sm"
						className="bg-background/90 shadow-sm"
						aria-label={`Edit ${collection.name}`}
						title="Edit name and colour"
					>
						<Pencil aria-hidden="true" />
					</Button>
				</EditCollectionDialog>
				<DeleteCollectionButton
					id={collection.id}
					name={collection.name}
					count={collection.count}
				/>
			</div>
		</div>
	);
}

// A picture peeking out of the folder; it simply isn't there if it fails.
function CoverImage({ src, place }: { src: string; place: string }) {
	const { broken, imageProps } = useBrokenImage();
	if (broken) return null;
	return (
		<img
			src={src}
			alt=""
			className={`absolute h-28 w-[48%] rounded-xl border-4 border-white object-cover shadow-md transition-transform duration-300 ease-release motion-reduce:transition-none ${place}`}
			loading="lazy"
			referrerPolicy="no-referrer"
			{...imageProps}
		/>
	);
}

// An empty folder outline at the end of the grid: another way into the dialog.
function NewFolderTile() {
	return (
		<NewCollectionDialog>
			<button
				type="button"
				className="flex h-56 w-full flex-col items-center justify-center gap-2 rounded-[24px] border-3 border-dashed p-6 text-center transition-colors hover:border-brand/60 hover:bg-brand-soft"
			>
				<span className="flex size-12 -rotate-6 items-center justify-center rounded-full bg-brand-soft text-brand">
					<Plus className="size-6" aria-hidden="true" />
				</span>
				<span className="font-display text-xl font-black tracking-tight">
					New collection
				</span>
				<span className="text-xs font-medium text-muted-foreground">
					Pick a name and a colour
				</span>
			</button>
		</NewCollectionDialog>
	);
}
