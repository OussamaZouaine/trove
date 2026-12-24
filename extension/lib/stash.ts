// Saving a reviewed list of tabs, then closing the ones that are safe to close.
// The browser and the server are passed in, so this can be tested without
// either. The rule it exists for: a tab closes only when its link is confirmed
// to be in Trove and the tab still shows that link.

export type StashItem = {
	url: string;
	// The same address can be open more than once.
	tabIds: number[];
	title: string;
	/** A collection name, or "" for none. */
	collection: string;
	alreadySaved: boolean;
};

export type StashDeps = {
	/** Finds or creates the collection by that name. Throws with a message. */
	collectionId: (name: string) => Promise<number>;
	save: (
		url: string,
		collectionId: number | undefined,
	) => Promise<{ ok: true } | { ok: false; status: number; error: string }>;
	/** Undefined when the tab is gone. */
	tabUrl: (tabId: number) => Promise<string | undefined>;
	closeTab: (tabId: number) => Promise<void>;
};

export type StashResult = {
	saved: number;
	closed: number;
	failed: { title: string; error: string }[];
};

// Each save fetches the page's preview on the server, so a few at a time.
const AT_ONCE = 4;

export async function runStash(
	items: StashItem[],
	close: boolean,
	deps: StashDeps,
	onProgress: (done: number) => void = () => {},
): Promise<StashResult> {
	const result: StashResult = { saved: 0, closed: 0, failed: [] };
	const safe = items.filter((item) => item.alreadySaved);
	const fresh = items.filter((item) => !item.alreadySaved);

	// Collections first and one by one, so a new name is created once.
	const ids = new Map<string, number | Error>();
	for (const { collection } of fresh) {
		if (!collection || ids.has(collection)) continue;
		try {
			ids.set(collection, await deps.collectionId(collection));
		} catch (error) {
			ids.set(collection, error as Error);
		}
	}

	let next = 0;
	let done = 0;
	async function worker() {
		while (next < fresh.length) {
			const item = fresh[next++] as StashItem;
			const id = ids.get(item.collection);
			// Better to leave the tab open than to file it somewhere else.
			if (id instanceof Error) {
				result.failed.push({ title: item.title, error: id.message });
			} else {
				const answer = await deps.save(item.url, id);
				if (answer.ok) result.saved++;
				// 409: saved meanwhile, which is just as safe.
				if (answer.ok || answer.status === 409) safe.push(item);
				else result.failed.push({ title: item.title, error: answer.error });
			}
			onProgress(++done);
		}
	}
	await Promise.all(Array.from({ length: AT_ONCE }, worker));

	if (close) {
		for (const item of safe) {
			for (const tabId of item.tabIds) {
				// Someone may have browsed on while the list was open.
				if ((await deps.tabUrl(tabId)) !== item.url) continue;
				try {
					await deps.closeTab(tabId);
					result.closed++;
				} catch {
					// Already closed.
				}
			}
		}
	}
	return result;
}
