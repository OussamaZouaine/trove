import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { DeleteCollectionButton } from "#/components/delete-collection-button";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { createCollection, getCollections } from "#/server/collections";

// CONCEPT: this route has a loader (like the board) but no search params. The
// loader's result type flows into `Route.useLoaderData()` automatically.
export const Route = createFileRoute("/_app/collections/")({
	loader: () => getCollections(),
	component: CollectionsPage,
});

type Collection = Awaited<ReturnType<typeof getCollections>>[number];

function CollectionsPage() {
	const collections = Route.useLoaderData();
	// Whether the dashed tile is showing the "name your collection" form.
	const [creating, setCreating] = useState(false);

	return (
		<div className="flex flex-col gap-8">
			<header className="flex flex-wrap items-start justify-between gap-4">
				<div className="flex flex-col gap-1.5">
					<h1 className="text-3xl font-semibold tracking-tight">Collections</h1>
					<p className="text-sm text-muted-foreground">
						Group related bookmarks so you can find a whole topic at once.
					</p>
				</div>
				<Button
					type="button"
					className="h-10 px-4"
					onClick={() => setCreating(true)}
				>
					<Plus aria-hidden="true" />
					New collection
				</Button>
			</header>

			<ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
				{collections.map((collection) => (
					<li key={collection.id}>
						<CollectionCard collection={collection} />
					</li>
				))}
				<li>
					<NewCollectionTile
						creating={creating}
						onStart={() => setCreating(true)}
						onDone={() => setCreating(false)}
					/>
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
function NewCollectionTile({
	creating,
	onStart,
	onDone,
}: {
	creating: boolean;
	onStart: () => void;
	onDone: () => void;
}) {
	const router = useRouter();
	const create = useServerFn(createCollection);
	const [name, setName] = useState("");
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError("");
		setSaving(true);
		try {
			await create({ data: { name } });
			setName("");
			onDone();
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setSaving(false);
		}
	}

	const tile =
		"flex h-full min-h-56 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed bg-muted/50 p-6 text-center";

	if (!creating) {
		return (
			<button
				type="button"
				onClick={onStart}
				className={`${tile} w-full transition-colors hover:border-brand/50 hover:bg-brand-soft`}
			>
				<span className="flex size-10 items-center justify-center rounded-full bg-brand-soft text-brand">
					<Plus className="size-5" aria-hidden="true" />
				</span>
				<span className="text-sm font-semibold">New collection</span>
				<span className="text-xs text-muted-foreground">
					Start with a name, add links later
				</span>
			</button>
		);
	}

	return (
		<form onSubmit={handleSubmit} className={tile}>
			{/* Focus moves into the form because the user just asked for it. */}
			<Input
				autoFocus
				value={name}
				onChange={(e) => setName(e.target.value)}
				placeholder="Collection name"
				aria-label="Collection name"
				maxLength={60}
				className="bg-background"
			/>
			{error && (
				<p role="alert" className="text-sm font-medium text-destructive">
					{error}
				</p>
			)}
			<div className="flex gap-2">
				<Button type="submit" disabled={saving}>
					{saving ? "Creating..." : "Create"}
				</Button>
				<Button
					type="button"
					variant="ghost"
					disabled={saving}
					onClick={() => {
						setName("");
						setError("");
						onDone();
					}}
				>
					Cancel
				</Button>
			</div>
		</form>
	);
}
