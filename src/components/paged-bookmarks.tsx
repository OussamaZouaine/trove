import { useServerFn } from "@tanstack/react-start";
import { type ReactNode, useState } from "react";
import { BookmarkCard } from "#/components/bookmark-card";
import { Button } from "#/components/ui/button";
import { getBookmarks } from "#/server/bookmarks";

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
			{/* Responsive grid: the column count is chosen by viewport width using
			    Tailwind's mobile-first breakpoints (1 column by default, 2 from
			    `sm`, 3 from `lg`). */}
			<ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
				{bookmarks.map((bookmark) => (
					// `key` lets React match list items between renders (needed
					// because the list changes when bookmarks are added/removed).
					<li key={bookmark.id}>
						<BookmarkCard bookmark={bookmark} />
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
		</>
	);
}
