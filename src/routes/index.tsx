import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { type FormEvent, useState } from "react";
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
		<main className="mx-auto max-w-2xl p-8">
			<h1 className="text-3xl font-bold">Trove</h1>

			<form onSubmit={handleSubmit} className="mt-6 flex gap-2">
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
				<p role="alert" className="mt-2 text-sm text-red-600">
					{error}
				</p>
			)}

			<ul className="mt-8 space-y-2">
				{bookmarks.map((bookmark) => (
					<li key={bookmark.id}>
						{/* rel="noopener noreferrer": the opened page can't reach window.opener */}
						<a
							href={bookmark.url}
							target="_blank"
							rel="noopener noreferrer"
							className="break-all underline"
						>
							{/* Plain-text stand-in until the cards UI (phase 3);
							    older rows saved before phase 2 have no title. */}
							{bookmark.title ?? bookmark.url}
						</a>
					</li>
				))}
			</ul>
		</main>
	);
}
