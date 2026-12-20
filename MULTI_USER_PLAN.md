# Multi-user accounts and Google sign-in

Status: planned, not implemented.
Last updated: 2026-12-20.

## Goal

Let a few friends test Trove with their own accounts, while every person sees
and changes only their own bookmarks, collections, tags, summaries and extension
tokens.

The owner keeps the existing email/password login. Friends sign in with Google.
Trove is not becoming a social app: no sharing, no public profiles, no team
spaces.

## What already works

- Better Auth owns `user`, `session`, `account` and `verification`, so the
  database can already hold multiple accounts.
- `authMiddleware` (`src/server/auth.ts`) rejects logged-out calls and exposes
  `context.user`.
- The `_app` route guard redirects logged-out visitors to `/sign-in`.
- The browser extension authenticates with personal access tokens instead of
  the session cookie.

## The actual gap

Every data table is global:

- `bookmarks.url` is globally unique, so two people cannot save the same link.
- `collections.name` is globally unique, so two people cannot both have
  "articles".
- `api_tokens` has no owner.
- All server functions authenticate but then query the whole database.
- Updates and deletes use only the supplied row id, so one user could change
  another user's row by guessing an id.
- The extension token resolves to a token row, not to a user.

## Ownership model

```
Browser (session cookie)        Extension (Bearer token)
        |                               |
authMiddleware -> user.id     authenticateToken -> user.id
        +---------------+---------------+
                        |
        Every query: WHERE user_id = :userId
        Every supplied id: ownership check
                        |
        Postgres: owner columns, per-user unique constraints,
        composite FK for bookmark -> collection
```

Rules:

1. Derive `userId` only on the server from the session or token. Never accept
   it from request input.
2. Scope reads, writes, updates and deletes with `user_id`.
3. Treat another user's id exactly like a deleted row in errors, so the API
   does not reveal that it exists.
4. Do not use Postgres row-level security. With a pooled Drizzle connection it
   needs a transaction per request; application guards plus constraints are
   simpler and easier to test.

## Schema changes

Files: `src/db/schema.server.ts`, `drizzle.config.ts` workflow.

- Add `userId text not null references user.id on delete cascade` to
  `collections`, `bookmarks` and `api_tokens`.
- Replace `collections.name unique` with `unique(userId, name)`.
- Replace `bookmarks.url unique` with `unique(userId, url)`.
- Add indexes for common per-user queries:
  - bookmarks `(userId, id)` for newest-first pagination
  - bookmarks `(userId, collectionId)`
  - bookmarks `(userId, enrichStatus)`
  - collections `(userId, name)`
  - api_tokens `(userId)`
- Add a composite foreign key from `bookmarks(collectionId, userId)` to
  `collections(id, userId)` so the database itself refuses a cross-user link.
  This needs a unique `(id, userId)` constraint on collections.
- Move the Better Auth table declarations above the app tables if needed so the
  `user` reference is easy to read.

Existing data must stay with the owner. Do not reset the production library.

## Server changes

### Bookmarks

File: `src/server/bookmarks.ts`

- `getBookmarks`: add `eq(bookmarks.userId, userId)` to both the page query and
  the total count.
- `searchBookmarks`: scope the query and the 8-row limit.
- `getTags`: add the owner filter to the raw SQL aggregate.
- `getBookmarkStats`: scope the grouped count.
- `addBookmark`: pass `context.user.id` into `saveBookmark`.
- `deleteBookmark`: delete with `id AND userId`; no-op is fine.
- `deleteAllBookmarks`: delete only the caller's rows.

File: `src/server/bookmarks.server.ts`

- `saveBookmark(url, collectionId, userId)`:
  - verify the collection belongs to `userId`;
  - check duplicates with `(userId, url)`;
  - insert `userId`;
  - use `onConflictDoNothing` on the per-user unique constraint.

### Collections

File: `src/server/collections.ts`

- Scope all reads: `getCollections`, `getCollectionNames`, `getCollection`.
- `getCollections`: join bookmarks on both `collectionId` and `userId`; scope the
  cover query.
- `createCollection`: insert the owner; conflict target becomes
  `(userId, name)`.
- `deleteCollection`, `renameCollection`: include `userId` in the `WHERE`.
- `setBookmarkCollection`, `setBookmarksCollection`:
  - verify the target collection belongs to the caller;
  - update only the caller's bookmarks;
  - report only rows actually moved.

### Import and export

Files: `src/server/import.ts`, `src/server/export.ts`

- Scope saved-URL checks, existing collection checks, inserts, upserts and
  export queries by user.
- Import conflict targets become `(userId, url)` and `(userId, name)`.
- Folder merging only merges the caller's collections.
- `exportBookmarks` selects only the caller's collections and bookmarks.

### Smart summaries

Files: `src/server/enrich.ts`, `src/server/enrich.server.ts`

- `getEnrichStats`: count only the caller's rows.
- `enrichBatch(userId, options)`: select pending or failed rows for that user.
- `enrichPending`: pass the session user id.
- `enrichBookmark`: load the row with `id AND userId`.
- `scripts/enrich.ts`: accept an optional user filter or document that the CLI
  backfill is an operator tool for all accounts.

### Extension and API tokens

Files: `src/server/api-tokens.ts`, `src/server/api-tokens.server.ts`,
`src/routes/api/extension/save.ts`, `src/routes/api/extension/collections.ts`

- `api_tokens.userId` is required.
- `listApiTokens`, `createApiToken`, `deleteApiToken`: scope by session user.
- `authenticateToken` returns `{ id, name, userId }`.
- Extension save: pass the token's `userId` to `saveBookmark`.
- Extension collections: list only the token owner's collections.
- `touchToken` stays keyed by token id.

### Scripts

File: `scripts/create-user.ts`

- Remove the one-account guard, or turn it into an explicit operator-only check.
- The script remains useful for creating the owner account and resetting the
  owner password.

## Auth and Google sign-in

File: `src/lib/auth.server.ts`, `src/routes/sign-in.tsx`,
`src/lib/auth-client.ts`

- Add the Better Auth Google provider with `GOOGLE_CLIENT_ID` and
  `GOOGLE_CLIENT_SECRET`.
- Add a "Continue with Google" button above the email/password form.
- Pass the existing validated `?redirect=` path to
  `authClient.signIn.social({ provider: "google", callbackURL })`.
- Verify that the owner's existing email/password account links to Google when
  the email matches. If Better Auth does not link automatically, configure
  trusted providers or link the account once from Settings.
- Hide the password section for Google-only users, or show it as "Password not
  set for this account".
- Keep email/password enabled for the owner.

### Who may sign up

Decision pending. Recommended: Google sign-in plus an allowlist.

- `ALLOWED_EMAILS` (comma-separated env var) or a small database allowlist.
- Reject user creation for other emails in a Better Auth database hook.
- Also keep the Google OAuth consent screen in Testing and add friends as test
  users; Google then blocks unrelated accounts before Trove sees them.
- Limit: up to 100 test users, and test-mode refresh tokens expire after about
  7 days. Friends may need to sign in again weekly.

The alternative is open Google sign-up. It is simpler, but anyone with the URL
can create an account and consume the shared Gemini quota and page-fetch
capacity.

### Google Cloud setup (owner)

1. Create an OAuth 2.0 Client ID of type "Web application".
2. Authorized redirect URIs:
   - `https://trove.up.railway.app/api/auth/callback/google`
   - `http://localhost:3000/api/auth/callback/google`
3. OAuth consent screen: External, Testing; add friends' Gmail addresses as
   test users.
4. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to `.env` locally and to
   the Railway `trove` service.
5. Keep `BETTER_AUTH_URL` matching the public Railway URL.

### Rate limiting note

The current Better Auth rate limiter is per client IP. Behind Railway's proxy,
configure trusted proxy headers or the limit may treat every visitor as the
same IP. Check this before inviting friends.

## Migration runbook

The production database has real data and must be preserved.

1. Take a Railway Postgres backup or `pg_dump` before changing anything.
2. Run the migration against a local copy first.
3. Add `user_id` as nullable, backfill every existing row with the owner's
   `user.id`, then set `NOT NULL`.
4. Drop the old global unique constraints and create the per-user ones.
5. Add the composite collection foreign key after the backfill.
6. Deploy the code in the same short window. Old code does not write
   `user_id`, so expect a short maintenance window (about 1–2 minutes).
7. Verify before/after counts: bookmarks, collections, tokens.
8. Sign in as the owner and confirm the board, collections, search, import,
   export and extension still work.

Order matters: new code must not query `user_id` before the column exists.

## Isolation test matrix

Create two local accounts, A and B, each with at least one bookmark, one
collection and one extension token.

### Reads

- B's board, search, tags, stats and palette never include A's rows.
- B's collection list shows only B's collections and counts.
- `/collections/<A id>` returns 404 for B.
- B's export contains only B's bookmarks.

### Writes

- B cannot rename or delete A's collection.
- B cannot delete A's bookmark.
- B cannot move A's bookmark into B's collection.
- B cannot move B's bookmark into A's collection.
- B cannot bulk-move A's bookmarks.
- B cannot import into A's collection.
- B cannot enrich A's bookmark.
- B cannot wipe A's bookmarks with delete-all.
- B can save a URL that A already saved.
- B can create a collection with the same name as A's.

### Extension

- Token A lists only A's collections.
- Token A saving with a collection id owned by B fails cleanly.
- Token A never sees or changes B's bookmarks.
- Revoking A's token does not affect B's tokens.

### Auth

- Google sign-in creates a user and session only for allowed emails.
- Owner links the existing email/password account to Google.
- Signing out of one account does not affect the other.
- A Google-only account sees no password form.

Automate the repeatable parts with `tsx` and Node's built-in `node:test`, using
the local Postgres container. No new test dependency is needed.

## UI changes

- Sign-in: Google button, keep the existing email/password form.
- Settings: account section shows the signed-in email; hide or explain the
  password section for Google-only accounts.
- Sidebar already shows the signed-in user from the session, so it needs no
  ownership work.
- No visual redesign required.

## Time estimate

| Phase | Estimate |
|---|---:|
| Google OAuth setup (owner) | 20–30 min |
| Schema and migration script | 1–1.5 h |
| Scope server functions and shared helpers | 2.5–3.5 h |
| Google sign-in UI, allowlist, settings tweaks | 1–1.5 h |
| Isolation tests and two-account QA | 1.5–2 h |
| Production migration, deploy, verification | 1 h |
| **Total implementation** | **7–9.5 h** |

Suggested split:

- Session 1: schema, migration, all server scoping, local isolation tests.
- Session 2: Google auth, allowlist, extension, production migration and QA.

## Open decisions

1. Sign-up gate: Google plus email allowlist (recommended) or open Google
   sign-up.
2. Friends' emails, if using the allowlist.
3. Whether the CLI `pnpm enrich` backfill should process every account or take
   a `--user` filter.

## Out of scope for this change

- Sharing bookmarks or collections between accounts.
- Public profiles or published boards.
- Teams, roles or admin screens.
- Billing or per-user quotas.
- Moving metadata fetching to a shared cache.
