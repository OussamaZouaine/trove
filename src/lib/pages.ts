type Page<T> = { items: T[]; nextCursor: number | null };

// Fetches `count` pages in a row, starting after `cursor`. Sequential because
// each cursor comes from the page before it.
export async function loadPages<T>(
	cursor: number | null,
	count: number,
	load: (cursor: number) => Promise<Page<T>>,
): Promise<Page<T>> {
	const items: T[] = [];
	let next = cursor;
	for (let i = 0; i < count && next !== null; i++) {
		const page = await load(next);
		items.push(...page.items);
		next = page.nextCursor;
	}
	return { items, nextCursor: next };
}

// The older pages to draw under a first page that may be newer than they are.
// After a delete the first page pulls a row up from page two, so anything it
// now covers is dropped or it would show twice (ids run newest first).
export function olderThan<T extends { id: number }>(
	appended: T[],
	first: Page<T>,
): T[] {
	const last = first.items.at(-1);
	if (first.nextCursor === null || !last) return [];
	return appended.filter((item) => item.id < last.id);
}
