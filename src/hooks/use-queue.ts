import { useRouter, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getQueueCount, queueBookmark } from "#/server/queue";

type Item = { id: number; kind: string | null; queuedAt: Date | null };

export function queueLabel(item: Item) {
	return item.kind === "youtube" ? "Watch later" : "Read later";
}

// Adds to or removes from the queue, with Undo. Resolves to false if it failed.
export function useQueue() {
	const router = useRouter();
	const queue = useServerFn(queueBookmark);
	// Adding fetches the page for its length, which can take seconds.
	const [busy, setBusy] = useState(false);

	async function set(data: { id: number; on: boolean; at?: Date }) {
		setBusy(true);
		try {
			await queue({ data });
			// CONCEPT: `router.invalidate()` re-runs the loaders on screen, so the
			// card and the list show the new state (Next.js: `router.refresh()`).
			await router.invalidate();
			return true;
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "That didn't work");
			return false;
		} finally {
			setBusy(false);
		}
	}

	return {
		busy,
		add: async (item: Item) => {
			const ok = await set({ id: item.id, on: true });
			if (ok) toast("Added to Later");
			return ok;
		},
		// `done` says which word to use: finished it, or changed your mind.
		remove: async (item: Item, done = false, onUndone?: () => void) => {
			const ok = await set({ id: item.id, on: false });
			if (ok) {
				toast(done ? "Done. Still in your library." : "Removed from Later", {
					action: {
						label: "Undo",
						onClick: async () => {
							const at = item.queuedAt ?? undefined;
							if (await set({ id: item.id, on: true, at })) onUndone?.();
						},
					},
				});
			}
			return ok;
		},
	};
}

// The sidebar badge. Fetched after each navigation or `router.invalidate()`,
// the same way as the Dig badge (use-dig-waiting.ts).
export function useQueueCount(): number {
	const [count, setCount] = useState(0);
	const loadedAt = useRouterState({
		select: (s) => s.matches.at(-1)?.updatedAt,
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: loadedAt is the refetch signal.
	useEffect(() => {
		let stale = false;
		getQueueCount()
			.then((value) => {
				if (!stale) setCount(value);
			})
			// A badge is decoration: a failed count must not break the page.
			.catch(() => {});
		return () => {
			stale = true;
		};
	}, [loadedAt]);

	return count;
}
