import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { localDay } from "#/lib/dig";
import { getDigWaiting } from "#/server/dig";

// How many Dig cards wait today. Fetched in an effect, not in a loader, because
// "today" depends on the browser's timezone and the server renders first.
export function useDigWaiting(): number {
	const [waiting, setWaiting] = useState(0);
	// CONCEPT: each route match records when its loader last answered, so this
	// changes on navigation and on `router.invalidate()` alike.
	const loadedAt = useRouterState({
		select: (s) => s.matches.at(-1)?.updatedAt,
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: loadedAt is the refetch signal.
	useEffect(() => {
		let stale = false;
		getDigWaiting({ data: { day: localDay() } })
			.then((count) => {
				if (!stale) setWaiting(count);
			})
			// A badge is decoration: a failed count must not break the page.
			.catch(() => {});
		return () => {
			stale = true;
		};
	}, [loadedAt]);

	return waiting;
}
