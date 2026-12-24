// One-off backfill for X posts saved before Trove could read them. Touches the
// owner's rows only, and keeps a title that came from somewhere better (an
// import file). Only counts unless `--apply` is given. Run like enrich:
//
//   npx tsx --env-file=.env scripts/refresh-x.ts [--apply]
import { and, eq, getTableColumns, isNull, or, sql } from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks, user } from "#/db/schema.server";
import { fetchXPost, xPostId } from "#/server/x-post.server";

async function main() {
	const apply = process.argv.includes("--apply");
	const rows = await db
		.select(getTableColumns(bookmarks))
		.from(bookmarks)
		.innerJoin(user, eq(user.id, bookmarks.userId))
		.where(
			and(
				eq(user.role, "owner"),
				isNull(bookmarks.description),
				or(
					sql`${bookmarks.url} like '%x.com/%/status/%'`,
					sql`${bookmarks.url} like '%twitter.com/%/status/%'`,
				),
			),
		);

	let updated = 0;
	let unreadable = 0;
	for (const row of rows) {
		const id = xPostId(new URL(row.url));
		if (!id) continue;
		const post = await fetchXPost(id);
		if (!post) {
			unreadable++;
			continue;
		}
		const host = new URL(row.url).hostname;
		const placeholder = !row.title || [host, "X"].includes(row.title);
		if (apply) {
			await db
				.update(bookmarks)
				.set({
					title: placeholder ? post.title : row.title,
					description: post.description,
					// A summary that failed for lack of text can work now.
					enrichStatus:
						row.enrichStatus === "failed" ? "pending" : row.enrichStatus,
				})
				.where(eq(bookmarks.id, row.id));
		}
		updated++;
		await new Promise((resolve) => setTimeout(resolve, 500));
	}

	const summarized = rows.filter((row) => row.summary).length;
	console.log(
		`${rows.length} X posts without text: ${updated} ${apply ? "updated" : "readable"}, ${unreadable} unreadable, ${summarized} already summarized.`,
	);
	process.exit(0);
}

void main();
