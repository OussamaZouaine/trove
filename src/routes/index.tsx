import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { type FormEvent, useState } from "react";
import { BookmarkCard } from "#/components/bookmark-card";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { addBookmark, getBookmarks } from "#/server/bookmarks";

// CONCEPT: route loader. It runs before the route renders: on the server for
// the first page load (SSR), then in the browser on client-side navigations.
// It replaces fetching in a Next.js server component or `getServerSideProps`.
// The result is read in the component with `Route.useLoaderData()`.
export const Route = createFileRoute("/")({
	loader: () => getBookmarks(),
	component: Home,
});

function Home() {
	const bookmarks = Route.useLoaderData();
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

	return (
		// Wider container for the card grid. `p-4` on phones, `sm:p-8` above.
		<main className="mx-auto max-w-6xl p-4 sm:p-8">
			<h1 className="text-3xl font-bold">Trove</h1>

			{/* The form stays narrower than the grid so it reads well on desktop. */}
			<form onSubmit={handleSubmit} className="mt-6 flex max-w-2xl gap-2">
				<Input
					value={url}
					onChange={(e) => setUrl(e.target.value)}
					placeholder="Paste a link..."
					aria-label="URL to save"
				/>
				<Button type="submit" disabled={saving}>
					{saving ? "Saving..." : "Add"}
				</Button>
			</form>
			{/* role="alert" makes screen readers announce the error when it appears */}
			{error && (
				<p role="alert" className="mt-2 text-sm text-destructive">
					{error}
				</p>
			)}

			{bookmarks.length === 0 ? (
				<p className="mt-12 text-center text-muted-foreground">
					Nothing saved yet. Paste a link above to get started.
				</p>
			) : (
				// Responsive grid: the column count is chosen by viewport width using
				// Tailwind's mobile-first breakpoints (1 column by default, 2 from
				// `sm`, 3 from `lg`).
				<ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{bookmarks.map((bookmark) => (
						// `key` lets React match list items between renders (needed
						// because the list changes when bookmarks are added/removed).
						<li key={bookmark.id}>
							<BookmarkCard bookmark={bookmark} />
						</li>
					))}
				</ul>
			)}
		</main>
	);
}
