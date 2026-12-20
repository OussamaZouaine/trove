import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import type { bookmarks } from "#/db/schema.server";
import { enrichBookmark } from "#/server/enrich";

type Bookmark = typeof bookmarks.$inferSelect;

// The sparkles button on a bookmark card or list row: summarizes and tags this
// one item with Gemini. It calls the auth-gated `enrichBookmark` server function
// (not the batch one), then invalidates the route loaders so the new summary,
// tags and tag filter appear without a manual refresh.
//
// A failure is shown as a small fixed toast: the button itself has no room for
// text on a card, and the server's messages are written to be read ("Add
// GEMINI_API_KEY...", "rate limit reached").
export function SummarizeBookmarkButton({ bookmark }: { bookmark: Bookmark }) {
	const router = useRouter();
	const run = useServerFn(enrichBookmark);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const done = bookmark.enrichStatus === "done";
	const label = done
		? "Regenerate summary and tags"
		: "Generate summary and tags";

	// Clear the toast after a few seconds so it does not sit over the board
	// forever; clicking again replaces it anyway.
	useEffect(() => {
		if (!error) return;
		const timer = setTimeout(() => setError(""), 7000);
		return () => clearTimeout(timer);
	}, [error]);

	async function handleClick() {
		setBusy(true);
		setError("");
		try {
			await run({ data: { id: bookmark.id } });
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not summarize");
		} finally {
			setBusy(false);
		}
	}

	return (
		<>
			<Button
				type="button"
				variant="secondary"
				size="icon"
				disabled={busy}
				onClick={handleClick}
				aria-label={busy ? "Summarizing..." : label}
				aria-busy={busy}
				title={busy ? "Summarizing..." : label}
				// Same surface as the folder button so the action cluster reads as
				// one group. Brand colour means a summary already exists.
				className={`bg-background/90 shadow-sm hover:bg-accent ${
					done ? "text-brand" : "text-muted-foreground"
				}`}
			>
				{busy ? (
					<Loader2
						className="animate-spin motion-reduce:animate-none"
						aria-hidden="true"
					/>
				) : (
					<Sparkles aria-hidden="true" />
				)}
			</Button>
			{error && (
				<span
					role="alert"
					className="fixed bottom-4 left-1/2 z-50 w-max max-w-xs -translate-x-1/2 rounded-lg bg-destructive px-4 py-2 text-center text-sm text-white shadow-lg"
				>
					{error}
				</span>
			)}
		</>
	);
}
