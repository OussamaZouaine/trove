// What the extension needs before stashing tabs: which are already saved, and
// where the rest might go. Saving itself goes through `saveBookmark`, one tab
// at a time, so the extension only closes tabs that are confirmed.
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks } from "#/db/schema.server";
import { addBookmarkSchema } from "./bookmarks";
import { listCollectionNames } from "./collections.server";
import { suggestCollections } from "./enrich.server";
import { takeSlot } from "./rate-limit.server";

export async function planStash(
	userId: string,
	tabs: { url: string; title: string }[],
) {
	takeSlot("stashPlan", userId);
	// Cleaned the way saving cleans them, or a tracking parameter would hide
	// that a link is already saved.
	const cleaned = tabs.map((tab) => {
		const parsed = addBookmarkSchema.safeParse({ url: tab.url });
		return parsed.success ? parsed.data.url : null;
	});
	const urls = cleaned.filter((url) => url !== null);

	const [rows, collections] = await Promise.all([
		urls.length
			? db
					.select({ url: bookmarks.url })
					.from(bookmarks)
					.where(
						and(
							eq(bookmarks.userId, userId),
							// A let-go link is not "saved": stashing it brings it back.
							isNull(bookmarks.archivedAt),
							inArray(bookmarks.url, urls),
						),
					)
			: [],
		listCollectionNames(userId),
	]);
	const saved = new Set(rows.map((row) => row.url));

	// Only new, savable tabs are worth sorting.
	const fresh = tabs.flatMap((tab, i) => {
		const url = cleaned[i];
		return url && !saved.has(url) ? [{ i, url, title: tab.title }] : [];
	});
	const suggestions = fresh.length
		? await suggestCollections(
				userId,
				fresh,
				collections.map((c) => c.name),
			)
		: [];
	const byTab = new Map(fresh.map((tab, n) => [tab.i, suggestions?.[n]]));

	return {
		collections,
		suggested: suggestions !== null,
		tabs: tabs.map((_, i) => ({
			savable: cleaned[i] !== null,
			saved: saved.has(cleaned[i] ?? ""),
			collection: byTab.get(i) ?? null,
		})),
	};
}
