import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const bookmarks = pgTable("bookmarks", {
	id: serial("id").primaryKey(),
	// `unique()` makes Postgres itself refuse a second row with the same URL.
	// The app also checks first (to give a friendly message), but only the
	// database can guarantee it when two requests race each other.
	url: text("url").notNull().unique(),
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
