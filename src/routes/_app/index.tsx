import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { type FormEvent, useState } from "react";
import { z } from "zod";
import { BookmarkCard } from "#/components/bookmark-card";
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
const searchSchema = z.object({
	kind: z.enum(["video", "link"]).optional().catch(undefined),
});

export const Route = createFileRoute("/_app/")({
	validateSearch: searchSchema,
	loader: () => getBookmarks(),
	component: Home,
});

function Home() {
	const bookmarks = Route.useLoaderData();
	// CONCEPT: `Route.useSearch()` returns the validated search params, fully typed.
	const { kind } = Route.useSearch();
	// We filter the list the loader already fetched instead of asking the server
	// again: it is the same data, and the switch is instant. YouTube rows are
	// "video"; everything else (including old rows with no kind) is a "link".
	const visible = kind
		? bookmarks.filter((b) => (b.kind === "youtube") === (kind === "video"))
		: bookmarks;
	const router = useRouter();

	// CONCEPT: `useServerFn` wraps a server function so it plays well with the
	// router (for example it handles redirects thrown from the server).
	const add = useServerFn(addBookmark);

	const [url, setUrl] = useState("");
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);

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
					{bookmarks.length === 1
						? "1 bookmark"
						: `${bookmarks.length} bookmarks`}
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

			<section className="flex flex-col gap-4">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<h2 className="text-xl font-semibold tracking-tight">
						Recently saved
					</h2>
					<nav aria-label="Filter by type" className="flex gap-2">
						<FilterPill kind={undefined}>All</FilterPill>
						<FilterPill kind="video">Videos</FilterPill>
						<FilterPill kind="link">Links</FilterPill>
					</nav>
				</div>
				{visible.length === 0 ? (
					<p className="py-12 text-center text-muted-foreground">
						{bookmarks.length === 0
							? "Nothing saved yet. Paste a link above to get started."
							: `No ${kind === "video" ? "videos" : "links"} saved yet.`}
					</p>
				) : (
					// Responsive grid: the column count is chosen by viewport width using
					// Tailwind's mobile-first breakpoints (1 column by default, 2 from
					// `sm`, 3 from `lg`).
					<ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
						{visible.map((bookmark) => (
							// `key` lets React match list items between renders (needed
							// because the list changes when bookmarks are added/removed).
							<li key={bookmark.id}>
								<BookmarkCard bookmark={bookmark} />
							</li>
						))}
					</ul>
				)}
			</section>
		</div>
	);
}

// One filter button. It is a real link to a URL with a `kind` search param, so
// it works with the back button, can be opened in a new tab, and needs no click
// handler.
// CONCEPT: `Link` marks the link that matches the current URL with the attribute
// `data-status="active"` (with `exact`, the search params must match too, so
// "All" is not highlighted while a filter is on). We style that attribute with
// Tailwind's data variants. Using `activeProps` with extra classes would not
// work here: both class sets would apply and the one defined later in the CSS
// wins, not the one written later in the string.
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
			search={kind ? { kind } : {}}
			activeOptions={{ exact: true }}
			className="inline-flex h-8 items-center rounded-full border px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground data-[status=active]:border-foreground data-[status=active]:bg-foreground data-[status=active]:text-background"
		>
			{children}
		</Link>
	);
}
