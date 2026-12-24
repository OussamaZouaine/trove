import { useRouteContext, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { menuRowClass } from "#/components/bookmark-actions";
import { Button } from "#/components/ui/button";
import type { bookmarks } from "#/db/schema.server";
import { enrichBookmark } from "#/server/enrich";

type Bookmark = typeof bookmarks.$inferSelect;

// Summarizes and tags one bookmark with Gemini. The state lives in this hook,
// called by the menu's owner, because the menu content unmounts on close: a
// request still running would lose its error and allow a duplicate.
export function useSummarize(id: Bookmark["id"]) {
	const router = useRouter();
	// The owner switches this on per person; the server checks it too.
	const allowed = useRouteContext({
		from: "/_app",
		select: (context) => context.user.aiEnabled,
	});
	const run = useServerFn(enrichBookmark);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");

	// Clear the error after a few seconds; clicking again replaces it anyway.
	useEffect(() => {
		if (!error) return;
		const timer = setTimeout(() => setError(""), 7000);
		return () => clearTimeout(timer);
	}, [error]);

	async function summarize() {
		setBusy(true);
		setError("");
		try {
			const result = await run({ data: { id } });
			await router.invalidate();
			return result;
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not summarize");
		} finally {
			setBusy(false);
		}
	}

	return { allowed, busy, error, summarize };
}

// The "Summarize" row in a bookmark's menu.
export function SummarizeBookmarkButton({
	done,
	busy,
	onClick,
}: {
	done: boolean;
	busy: boolean;
	onClick: () => void;
}) {
	return (
		<Button
			type="button"
			variant="ghost"
			disabled={busy}
			onClick={onClick}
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
	);
}
