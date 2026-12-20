import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { type FormEvent, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { addBookmark } from "#/server/bookmarks";

// The "paste a link and save it" form, used in two places: the tinted panel on
// the board and the header's "New bookmark" dialog. One component means one set
// of rules (validation messages, duplicate handling, refreshing the list).
export function AddBookmarkForm({
	collectionId,
	onAdded,
	autoFocus,
	inputClassName,
}: {
	// Save into this collection (the dialog opened from a collection page).
	collectionId?: number;
	// Called after a successful save; the dialog uses it to close itself.
	onAdded?: () => void;
	autoFocus?: boolean;
	inputClassName?: string;
}) {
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
			await add({ data: { url, collectionId } });
			setUrl("");
			// CONCEPT: `invalidate()` marks loader data stale and re-runs the
			// loaders, so the list refreshes. Same idea as `router.refresh()` or
			// `revalidatePath` in Next.js.
			await router.invalidate();
			onAdded?.();
		} catch (e) {
			// Validation errors thrown on the server arrive here as errors.
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setSaving(false);
		}
	}

	return (
		<div className="flex w-full flex-col gap-3">
			<form onSubmit={handleSubmit} className="flex w-full gap-2">
				<Input
					value={url}
					onChange={(e) => setUrl(e.target.value)}
					placeholder="Paste a link to save..."
					aria-label="URL to save"
					autoFocus={autoFocus}
					className={`h-11 min-w-0 flex-1 bg-background ${inputClassName ?? ""}`}
				/>
				<Button type="submit" disabled={saving} className="h-11 shrink-0 px-6">
					{saving ? "Saving..." : "Add"}
				</Button>
			</form>
			{/* role="alert" makes screen readers announce the error when it appears */}
			{error && (
				<p role="alert" className="text-sm font-medium text-destructive">
					{error}
				</p>
			)}
		</div>
	);
}
