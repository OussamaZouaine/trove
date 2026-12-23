import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckSquare, FolderInput } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { BookmarkCard } from "#/components/bookmark-card";
import { BookmarkPreview } from "#/components/bookmark-preview";
import { BookmarkRow } from "#/components/bookmark-row";
import { CollectionPicker } from "#/components/collection-picker";
import { BookmarkSticker, SearchSticker } from "#/components/stickers";
import { Button } from "#/components/ui/button";
import { type View, ViewToggle } from "#/components/view-toggle";
import { Wall } from "#/components/wall";
import { loadPages, olderThan } from "#/lib/pages";
import { getBookmarks } from "#/server/bookmarks";
import { setBookmarksCollection } from "#/server/collections";

// Collection names, loaded once by the `_app` layout: used to label each
// bookmark with the collection it is in.
const layoutRoute = getRouteApi("/_app");

// Shared empty set so "nothing selected" is a stable value between renders.
const EMPTY: Set<number> = new Set();

type Page = Awaited<ReturnType<typeof getBookmarks>>;

// The toolbar, the grid or list of bookmarks and the "Load more" button, shared
// by the board and the collection page. The route's loader supplies the FIRST
// page (server-rendered); this component fetches the following ones on demand.
// `filter` is what the loader used (kind / collection), so later pages match
// the first.
//
// The toolbar lives here (not in the routes) because Select mode is state of
// this component: keeping its button in the same row as the route's `filters`
// means they share one line, with the Select button and the layout switch
// pushed to the right.
export function PagedBookmarks({
	firstPage,
	filter,
	empty,
	view,
	onViewChange,
	filters,
	search,
	below,
	wall,
}: {
	firstPage: Page;
	filter: {
		kind?: "video" | "link";
		collectionId?: number;
		q?: string;
		tags?: string[];
	};
	empty: ReactNode;
	// Grid or list layout. It comes from the route's `?view=` search param.
	view: View;
	onViewChange: (next: View) => void;
	// Optional left side of the toolbar (the board's type pills).
	filters?: ReactNode;
	// Optional search box, placed on the right of the toolbar (a row of its own
	// on phones).
	search?: ReactNode;
	// Optional full-width rows under the toolbar (tag chips, active filters).
	below?: ReactNode;
	// Draw the grid view as the home page's wall instead of cards.
	wall?: boolean;
}) {
	const loadPage = useServerFn(getBookmarks);

	// id -> name for every collection, so a card can say where its bookmark is.
	// Not shown on a collection's own page: every card there would repeat the
	// page heading.
	const collections = layoutRoute.useLoaderData();
	const collectionNames = new Map(collections.map((c) => [c.id, c.name]));
	const showCollection = filter.collectionId === undefined;
	const nameOf = (collectionId: number | null) =>
		showCollection && collectionId !== null
			? collectionNames.get(collectionId)
			: undefined;

	// Pages fetched after the first one. They belong to a filter (`key`): change
	// it and we start again from page one. `base` is the loader result they
	// follow: an add, delete, move or summary re-runs the loader, and then the
	// same number of pages is fetched again (see the effect below).
	const [more, setMore] = useState<{
		key: string;
		base: Page;
		items: Page["items"];
		nextCursor: number | null;
		pages: number;
	} | null>(null);
	const filterKey = JSON.stringify(filter);
	const appended = more?.key === filterKey ? more : null;
	const stale = appended && appended.base !== firstPage ? appended : null;
	// While they are being fetched again the old rows stay up, so the page does
	// not shrink and lose the reader's place.
	const bookmarks = appended
		? [...firstPage.items, ...olderThan(appended.items, firstPage)]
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
	const router = useRouter();
	const moveMany = useServerFn(setBookmarksCollection);
	const [moving, setMoving] = useState(false);

	function toggle(id: number) {
		const ids = new Set(selected);
		if (!ids.delete(id)) ids.add(id);
		setPicked({ base: firstPage, ids });
	}

	// `null` means "No collection". The picker (CollectionPicker) already
	// translated its choice into an id or null.
	async function handleMove(collectionId: number | null) {
		setMoving(true);
		setError("");
		try {
			await moveMany({
				data: {
					bookmarkIds: [...selected],
					collectionId,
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

	const [previewing, setPreviewing] = useState<Page["items"][number] | null>(
		null,
	);

	const [loadingMore, setLoadingMore] = useState(false);
	const [error, setError] = useState("");

	useEffect(() => {
		if (!stale) return;
		let cancelled = false;
		const current = JSON.parse(filterKey);
		loadPages(firstPage.nextCursor, stale.pages, (cursor) =>
			loadPage({ data: { ...current, cursor } }),
		).then(
			(fresh) => {
				if (!cancelled) setMore({ ...stale, ...fresh, base: firstPage });
			},
			(e) => {
				if (cancelled) return;
				// Page one is fresh; "Load more" gets the rest back.
				setMore(null);
				setError(e instanceof Error ? e.message : "Something went wrong");
			},
		);
		return () => {
			cancelled = true;
		};
	}, [stale, firstPage, filterKey, loadPage]);

	async function handleLoadMore() {
		if (nextCursor === null) return;
		setLoadingMore(true);
		setError("");
		try {
			const page = await loadPage({ data: { ...filter, cursor: nextCursor } });
			setMore({
				key: filterKey,
				base: firstPage,
				items: [...(appended?.items ?? []), ...page.items],
				nextCursor: page.nextCursor,
				pages: (appended?.pages ?? 0) + 1,
			});
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setLoadingMore(false);
		}
	}

	// One row on desktop: filters, then Select and the layout switch pushed right
	// with `ml-auto`. On phones the filters take a row of their own, and the
	// search box shares the next one with the buttons.
	const controls = (
		<div className="flex flex-wrap items-center gap-x-2 gap-y-3 sm:gap-x-4">
			{filters && <div className="w-full sm:w-auto">{filters}</div>}
			{search && (
				<div className="min-w-0 flex-1 sm:ml-auto sm:w-60 sm:flex-none xl:w-72">
					{search}
				</div>
			)}
			<div
				className={`ml-auto flex items-center gap-2 ${search ? "sm:ml-0" : ""}`}
			>
				{bookmarks.length > 0 && (
					<Button
						type="button"
						variant={selecting ? "secondary" : "outline"}
						className="h-11 rounded-full px-4"
						// Icon-only on phones, so the toolbar fits one row.
						aria-label={selecting ? "Cancel selection" : "Select bookmarks"}
						onClick={() => {
							setSelecting(!selecting);
							setPicked(null);
						}}
					>
						<CheckSquare aria-hidden="true" />
						<span className="hidden sm:inline">
							{selecting ? "Cancel selection" : "Select"}
						</span>
					</Button>
				)}
				<ViewToggle value={view} onChange={onViewChange} />
			</div>
		</div>
	);
	const toolbar = (
		<div className="flex min-w-0 flex-col gap-3">
			{controls}
			{below}
		</div>
	);

	if (bookmarks.length === 0) {
		return (
			<>
				{toolbar}
				<div className="flex flex-col items-center gap-4 py-12 text-center">
					{filter.q || filter.tags || filter.kind ? (
						<SearchSticker className="size-16 rotate-6" />
					) : (
						<BookmarkSticker className="size-16 -rotate-6" />
					)}
					<p className="text-muted-foreground">{empty}</p>
				</div>
			</>
		);
	}

	return (
		<>
			{toolbar}
			{view === "list" ? (
				// List layout: one rounded box with hairlines between the rows.
				// `divide-y` draws the lines, `overflow-hidden` clips the select
				// highlight to the rounded corners.
				<ul className="card-surface divide-y overflow-hidden">
					{bookmarks.map((bookmark) => (
						<li key={bookmark.id}>
							<BookmarkRow
								bookmark={bookmark}
								collectionName={nameOf(bookmark.collectionId)}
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
			) : wall ? (
				<Wall
					bookmarks={bookmarks}
					onPreview={setPreviewing}
					selectionFor={
						selecting
							? (id) => ({
									selected: selected.has(id),
									onToggle: () => toggle(id),
								})
							: undefined
					}
				/>
			) : (
				// Responsive grid: the column count is chosen by viewport width using
				// Tailwind's mobile-first breakpoints (1 column by default, 2 from
				// `sm`, 3 from `lg`).
				<ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
					{bookmarks.map((bookmark) => (
						// `key` lets React match list items between renders (needed
						// because the list changes when bookmarks are added/removed).
						<li key={bookmark.id}>
							<BookmarkCard
								bookmark={bookmark}
								collectionName={nameOf(bookmark.collectionId)}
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
			)}
			<BookmarkPreview
				bookmark={previewing}
				collectionName={
					previewing ? nameOf(previewing.collectionId) : undefined
				}
				onClose={() => setPreviewing(null)}
			/>
			{nextCursor !== null && (
				<div className="flex flex-col items-center gap-2 pt-2">
					<Button
						type="button"
						variant="outline"
						className="h-10 px-5"
						disabled={loadingMore || stale !== null}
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
					{/* The same searchable picker as the folder button on a card. It
					    opens upward (`side="top"`) because this bar sits at the bottom
					    of the window. */}
					<CollectionPicker
						side="top"
						onPick={handleMove}
						disabled={selected.size === 0 || moving}
					>
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={selected.size === 0 || moving}
							aria-label="Move selected bookmarks to a collection"
						>
							<FolderInput aria-hidden="true" />
							{moving ? "Moving..." : "Move to..."}
						</Button>
					</CollectionPicker>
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
