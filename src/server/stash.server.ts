// What the extension needs before stashing tabs: which are already saved, and
// where the rest might go. Saving itself goes through `saveBookmark`, one tab
// at a time, so the extension only closes tabs that are confirmed.
import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks } from "#/db/schema.server";
import { hostSuggester } from "#/lib/stash";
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

	const [rows, collections, filed] = await Promise.all([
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
		// What is already filed: the AI's examples, and the fallback by site.
		db
			.select({
				url: bookmarks.url,
				title: bookmarks.title,
				collectionId: bookmarks.collectionId,
			})
			.from(bookmarks)
			.where(
				and(
					eq(bookmarks.userId, userId),
					isNull(bookmarks.archivedAt),
					isNotNull(bookmarks.collectionId),
				),
			)
			.orderBy(desc(bookmarks.createdAt))
			.limit(2000),
	]);
	const saved = new Set(rows.map((row) => row.url));

	// Only new, savable tabs are worth sorting.
	const fresh = tabs.flatMap((tab, i) => {
		const url = cleaned[i];
		return url && !saved.has(url) ? [{ i, url, title: tab.title }] : [];
	});
	const ai = fresh.length
		? await suggestCollections(
				userId,
				fresh,
				collections.map((c) => ({
					name: c.name,
					examples: filed
						.filter((row) => row.collectionId === c.id && row.title)
						.slice(0, 5)
						.map((row) => row.title as string),
				})),
			)
		: { suggestions: [], error: null };
	const nameOf = new Map(collections.map((c) => [c.id, c.name]));
	const bySite = hostSuggester(
		filed.flatMap((row) => {
			const collection = nameOf.get(row.collectionId as number);
			return collection ? [{ url: row.url, collection }] : [];
		}),
	);
	const byTab = new Map(
		fresh.map((tab, n) => [tab.i, ai.suggestions?.[n] ?? bySite(tab.url)]),
	);

	return {
		collections,
		suggested: ai.error === null,
		aiError: ai.error,
		tabs: tabs.map((_, i) => ({
			savable: cleaned[i] !== null,
			saved: saved.has(cleaned[i] ?? ""),
			collection: byTab.get(i) ?? null,
		})),
	};
}
