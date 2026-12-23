import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { menuRowClass } from "#/components/bookmark-actions";
import { Button } from "#/components/ui/button";
import type { bookmarks } from "#/db/schema.server";
import { enrichBookmark } from "#/server/enrich";

type Bookmark = typeof bookmarks.$inferSelect;

// The "Summarize" row in a bookmark's menu: summarizes and tags this one item
// with Gemini. It calls the auth-gated `enrichBookmark` server function
// (not the batch one), then invalidates the route loaders so the new summary,
// tags and tag filter appear without a manual refresh.
//
// A failure is shown under the row: the server's messages are written to be
// read ("Add GEMINI_API_KEY...", "rate limit reached").
export function SummarizeBookmarkButton({ bookmark }: { bookmark: Bookmark }) {
	const router = useRouter();
	const run = useServerFn(enrichBookmark);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const done = bookmark.enrichStatus === "done";

	// Clear the error after a few seconds; clicking again replaces it anyway.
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
				variant="ghost"
				disabled={busy}
				onClick={handleClick}
				aria-busy={busy}
				className={menuRowClass}
			>
				{busy ? (
					<Loader2
						className="animate-spin motion-reduce:animate-none"
						aria-hidden="true"
					/>
				) : (
					<Sparkles aria-hidden="true" />
				)}
				{busy ? "Summarizing..." : done ? "Redo summary" : "Summarize"}
			</Button>
			{error && (
				<p role="alert" className="px-3 pb-1 text-xs text-destructive">
					{error}
				</p>
			)}
		</>
	);
}
