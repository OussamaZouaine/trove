import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const bookmarks = pgTable("bookmarks", {
	id: serial("id").primaryKey(),
	url: text("url").notNull(),
	// "youtube" bookmarks render an embedded player, "link" ones a preview card.
	// Plain text instead of a Postgres enum: adding a kind later (vimeo, ...)
	// then needs no migration. The `$type` only narrows the TypeScript type.
	kind: text("kind").$type<"youtube" | "link">(),
	// The metadata columns are nullable on purpose: a bookmark must still be
	// saved when the target site is down or blocks scraping.
	title: text("title"),
	description: text("description"),
	image: text("image"),
	embedUrl: text("embed_url"),
	createdAt: timestamp("created_at").defaultNow().notNull(),
});
