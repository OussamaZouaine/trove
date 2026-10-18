import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { type ReactNode, useState } from "react";
import { BookmarkCard } from "#/components/bookmark-card";
import { Button } from "#/components/ui/button";
import { getBookmarks } from "#/server/bookmarks";
import { setBookmarksCollection } from "#/server/collections";

// Collection names, loaded by the `_app` layout (see move-to-collection.tsx).
const layoutRoute = getRouteApi("/_app");

// Shared empty set so "nothing selected" is a stable value between renders.
const EMPTY: Set<number> = new Set();

type Page = Awaited<ReturnType<typeof getBookmarks>>;

// The grid of cards plus the "Load more" button, shared by the board and the
// collection page. The route's loader supplies the FIRST page (server-rendered);
// this component fetches the following ones on demand. `filter` is what the
// loader used (kind / collection), so later pages match the first.
export function PagedBookmarks({
	firstPage,
	filter,
	empty,
}: {
	firstPage: Page;
	filter: { kind?: "video" | "link"; collectionId?: number };
	empty: ReactNode;
}) {
	const loadPage = useServerFn(getBookmarks);

	// Pages fetched after the first one. They are remembered together with the
	// loader result they were appended to (`base`): when the loader re-runs
	// (filter change, add, delete, move) it returns a new object, `base` no
	// longer matches, and we start again from the fresh first page. That avoids
	// showing stale rows, with no effect needed to "reset" state.
	const [more, setMore] = useState<{
		base: Page;
		items: Page["items"];
		nextCursor: number | null;
	} | null>(null);
	const appended = more?.base === firstPage ? more : null;
	const bookmarks = appended
		? [...firstPage.items, ...appended.items]
		: firstPage.items;
	const nextCursor = appended ? appended.nextCursor : firstPage.nextCursor;

	// Select mode. Like `more`, the chosen ids are tied to the loader result they
	// were picked from (`base`): a filter change or refresh returns a new object
	// and the selection quietly resets instead of holding ids that may be gone.
	const [selecting, setSelecting] = useState(false);
	const [picked, setPicked] = useState<{ base: Page; ids: Set<number> } | null>(
		null,
	);
	const selected = picked?.base === firstPage ? picked.ids : EMPTY;
	const collections = layoutRoute.useLoaderData();
	const router = useRouter();
	const moveMany = useServerFn(setBookmarksCollection);
	const [moving, setMoving] = useState(false);

	function toggle(id: number) {
		const ids = new Set(selected);
		if (!ids.delete(id)) ids.add(id);
		setPicked({ base: firstPage, ids });
	}

	async function handleMove(value: string) {
		if (value === "") return;
		setMoving(true);
		setError("");
		try {
			await moveMany({
				data: {
					bookmarkIds: [...selected],
					collectionId: value === "none" ? null : Number(value),
				},
			});
			setPicked(null);
			setSelecting(false);
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setMoving(false);
		}
	}

	const [loadingMore, setLoadingMore] = useState(false);
	const [error, setError] = useState("");

	async function handleLoadMore() {
		if (nextCursor === null) return;
		setLoadingMore(true);
		setError("");
		try {
			const page = await loadPage({ data: { ...filter, cursor: nextCursor } });
			setMore({
				base: firstPage,
				items: [...(appended?.items ?? []), ...page.items],
				nextCursor: page.nextCursor,
			});
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setLoadingMore(false);
		}
	}

	if (bookmarks.length === 0) {
		return <p className="py-12 text-center text-muted-foreground">{empty}</p>;
	}

	return (
		<>
			<div className="flex justify-end">
				<Button
					type="button"
					variant={selecting ? "secondary" : "outline"}
					size="sm"
					onClick={() => {
						setSelecting(!selecting);
						setPicked(null);
					}}
				>
					{selecting ? "Cancel selection" : "Select"}
				</Button>
			</div>
			{/* Responsive grid: the column count is chosen by viewport width using
			    Tailwind's mobile-first breakpoints (1 column by default, 2 from
			    `sm`, 3 from `lg`). */}
			<ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
				{bookmarks.map((bookmark) => (
					// `key` lets React match list items between renders (needed
					// because the list changes when bookmarks are added/removed).
					<li key={bookmark.id}>
						<BookmarkCard
							bookmark={bookmark}
							selection={
								selecting
									? {
											selected: selected.has(bookmark.id),
											onToggle: () => toggle(bookmark.id),
										}
									: undefined
							}
						/>
					</li>
				))}
			</ul>
			{nextCursor !== null && (
				<div className="flex flex-col items-center gap-2 pt-2">
					<Button
						type="button"
						variant="outline"
						className="h-10 px-5"
						disabled={loadingMore}
						onClick={handleLoadMore}
					>
						{loadingMore ? "Loading..." : "Load more"}
					</Button>
					{error && (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					)}
				</div>
			)}
			{selecting && (
				// `sticky bottom-4`: the bar stays at the bottom of the screen while
				// the list scrolls, but never leaves the list's own area.
				<div className="sticky bottom-4 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-lg">
					<span className="text-sm font-semibold">
						{selected.size} selected
					</span>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={() =>
							setPicked({
								base: firstPage,
								ids: new Set(bookmarks.map((b) => b.id)),
							})
						}
					>
						Select all {bookmarks.length} shown
					</Button>
					<select
						aria-label="Move selected bookmarks to"
						value=""
						disabled={selected.size === 0 || moving}
						onChange={(e) => handleMove(e.target.value)}
						className="h-9 rounded-md border bg-background px-2 text-sm disabled:opacity-50"
					>
						<option value="">{moving ? "Moving..." : "Move to..."}</option>
						<option value="none">No collection</option>
						{collections.map((c) => (
							<option key={c.id} value={c.id}>
								{c.name}
							</option>
						))}
					</select>
					{error && (
						<span role="alert" className="text-sm text-destructive">
							{error}
						</span>
					)}
				</div>
			)}
		</>
	);
}
