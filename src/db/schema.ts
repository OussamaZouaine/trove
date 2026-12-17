import {
	boolean,
	index,
	integer,
	pgTable,
	serial,
	text,
	timestamp,
} from "drizzle-orm/pg-core";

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

// Personal access tokens for the browser extension. The extension can't use the
// session cookie (HttpOnly, SameSite, and a `chrome-extension://` origin), so it
// authenticates with one of these instead. Only the SHA-256 hash is stored: a
// database leak must not hand out working tokens, and the plain token is shown
// exactly once, when it is created. There is no user column because Trove has
// one account; adding multi-user later means a `userId` here too.
export const apiTokens = pgTable("api_tokens", {
	id: serial("id").primaryKey(),
	// A label like "Chrome on my laptop", so the list is readable.
	name: text("name").notNull(),
	// `unique` turns "is this token valid?" into one indexed lookup.
	tokenHash: text("token_hash").notNull().unique(),
	// The first characters, safe to display, to tell two tokens apart.
	tokenPrefix: text("token_prefix").notNull(),
	createdAt: timestamp("created_at").defaultNow().notNull(),
	// Updated by the API on every request; null means never used.
	lastUsedAt: timestamp("last_used_at"),
});

// ---------------------------------------------------------------------------
// Auth tables, owned by Better Auth. Generated with `auth generate --adapter
// drizzle` and copied here so `drizzle-kit push` creates them with the rest.
// Don't rename columns: the library reads and writes them by these names.
// Ids are text (random strings the library makes), not serial numbers.
// ---------------------------------------------------------------------------

// A person who can sign in. Trove has exactly one.
export const user = pgTable("user", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	emailVerified: boolean("email_verified").default(false).notNull(),
	image: text("image"),
	createdAt: timestamp("created_at").defaultNow().notNull(),
	updatedAt: timestamp("updated_at")
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull(),
});

// One row per signed-in browser. The cookie holds `token`; deleting the row
// signs that browser out. `cascade`: deleting a user deletes their sessions.
export const session = pgTable(
	"session",
	{
		id: text("id").primaryKey(),
		expiresAt: timestamp("expires_at").notNull(),
		token: text("token").notNull().unique(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.$onUpdate(() => new Date())
			.notNull(),
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
	},
	(table) => [index("session_userId_idx").on(table.userId)],
);

// How a user signs in. For email + password this row holds the password HASH
// (never the password). Social providers would add their tokens here too.
export const account = pgTable(
	"account",
	{
		id: text("id").primaryKey(),
		accountId: text("account_id").notNull(),
		providerId: text("provider_id").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		accessToken: text("access_token"),
		refreshToken: text("refresh_token"),
		idToken: text("id_token"),
		accessTokenExpiresAt: timestamp("access_token_expires_at"),
		refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
		scope: text("scope"),
		password: text("password"),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [index("account_userId_idx").on(table.userId)],
);

// Short-lived tokens (email verification, password reset). Unused while those
// features are off, but the library expects the table to exist.
export const verification = pgTable(
	"verification",
	{
		id: text("id").primaryKey(),
		identifier: text("identifier").notNull(),
		value: text("value").notNull(),
		expiresAt: timestamp("expires_at").notNull(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [index("verification_identifier_idx").on(table.identifier)],
);
