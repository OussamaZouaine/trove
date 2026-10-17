import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

// A named group of bookmarks, like a folder. Declared before `bookmarks`
// because that table points at it.
export const collections = pgTable("collections", {
	id: serial("id").primaryKey(),
	// Unique so two collections can't share a name (the UI would show twins).
	name: text("name").notNull().unique(),
	createdAt: timestamp("created_at").defaultNow().notNull(),
});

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
	// A bookmark is in at most one collection (null = only in "All saved").
	// `onDelete: "set null"`: deleting a collection must NOT delete the links in
	// it; they just go back to being uncollected.
	collectionId: integer("collection_id").references(() => collections.id, {
		onDelete: "set null",
	}),
});
