# Multi-user plan

Status: **Now** is done and live (2026-12-23): both migration steps are applied
to production and `drizzle-kit push` shows no drift. **Later** is built on
branch `feat/invites-admin` and not deployed (see "Going live").
Backup taken before step 1: `Desktop/trove-backup-2026-12-23.dump`.
Last updated: 2026-12-23.

Nobody is waiting to join yet. So **Now** is only the data foundation, because it
gets more expensive with every feature added. Sign-up, admin and AI switches are
**Later**, when someone wants in.

## Now: every row has an owner

The app looks and behaves the same afterwards: one account, password login.

### Schema (`src/db/schema.server.ts`)

- `userId text not null references user.id on delete cascade` on `collections`,
  `bookmarks`, `api_tokens` and `dig_days`.
- `bookmarks.url` unique becomes `(userId, url)`; `collections.name` unique
  becomes `(userId, name)`.
- `dig_days` primary key becomes `(userId, day)`.
- Indexes: bookmarks `(userId, id)` and `(userId, collectionId)`; api_tokens
  `(userId)`.
- No composite FK for bookmark → collection: its `ON DELETE SET NULL` would
  also null `userId`, and Drizzle cannot limit it to one column. The code checks
  collection ownership and the tests cover it.

### Queries

Rules: `userId` comes only from the session or token, never from input. Every
read, write, update and delete filters on it. Another user's id behaves like a
missing row.

Move the queries into `*.server.ts` functions that take `userId`, so tests can
call them (server functions with middleware are hard to call from `node:test`).
The server function stays a thin wrapper.

| File | Watch for |
|---|---|
| `server/bookmarks.ts` | board, total, search, tags (raw SQL), stats, delete, delete all |
| `server/bookmarks.server.ts` | `saveBookmark` duplicate check, restore of an archived URL, conflict target; `removeBookmark`; the in-memory undo map must check the owner |
| `server/collections.ts`, `collections.server.ts` | reads, covers, create conflict target, rename, delete, single and bulk move (target and rows both owned) |
| `server/dig.ts` | hand, streak, badge, random picks, `decideDig`, `restoreBookmark`, Let go list |
| `server/import.ts`, `export.ts` | saved-URL checks, folder merging, both conflict targets, export |
| `server/enrich.ts`, `enrich.server.ts` | stats, single enrich; `pnpm enrich` stays an operator tool for all accounts |
| `server/api-tokens*.ts` | list, create, delete; `authenticateToken` returns `userId` |
| `routes/api/extension/*.ts` | save and collection list use the token's `userId` |

`scripts/create-user.ts` keeps its one-account guard.

### Tests

`node:test` through `tsx`, against a throwaway Postgres on port 5433, with two
users A and B inserted by the test. No new dependency.

- B's board, search, tags, stats, collections, Dig, Let go and export never
  include A's rows.
- B cannot delete, undo, restore, move, rename, enrich or wipe A's rows, or put
  a bookmark into A's collection (including by import or extension token).
- A and B can save the same URL, use the same collection name and get separate
  Dig hands for the same day.

### Migration (production has real data)

Hand-written SQL in `migrations/multi-user/`, not `drizzle-kit push`: push cannot
backfill. Rehearse on a restored copy of production first.

1. `pg_dump` the Railway database (match its Postgres version).
2. `1-expand.sql`: adds `user_id` defaulting to the one account, plus the new
   unique constraints beside the old ones.
3. Merge to `master` (auto-deploys). The old deployment keeps working meanwhile.
4. `2-contract.sql`: drops the defaults and old constraints, including the
   `dig_days` primary key (replaced by a unique index). After this the old build cannot be rolled back to,
   so run it only once the new one is checked.
5. Compare row counts, check board, search, Dig, import, export and extension,
   and confirm `drizzle-kit push --strict` reports no changes.

### Done when

The two-account tests pass, `tsc`, `pnpm check` and `pnpm build` are clean, the
app behaves as before in Chrome, and production counts match.

## Going live (Later)

1. Google Cloud: create an OAuth client (web), redirect URIs
   `https://trove.up.railway.app/api/auth/callback/google` and
   `http://localhost:3000/api/auth/callback/google`, then publish the consent
   screen (basic email/profile scopes need no review).
2. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on Railway.
3. Run `migrations/multi-user/3-access.sql` on production BEFORE merging (not
   `push`: it also makes the existing account the owner). Rehearsed locally.
4. Merge to `master`, then check: owner password sign-in, `/admin`, a real Google
   sign-in (invited and not), the extension, and that the sign-in rate limit
   counts per visitor (`x-real-ip`).

## Later: when someone wants in

Assumes a few friends, invite-only. Revisit if strangers could sign up.

### Sign-in and invites

- Google provider in Better Auth; the owner keeps email/password, and the
  matching Google email links to that account.
- Owner adds an email on the admin page; only invited emails can create an
  account (database hook). This is the real gate, not Google's test-user list.
- Redirect URIs: `/api/auth/callback/google` on
  `https://trove.up.railway.app` and `http://localhost:3000`; env
  `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- Behind Railway's proxy, configure trusted proxy headers or the rate limiter
  treats every visitor as one IP.
- Settings: hide the password section for Google-only accounts.
- Check that signing out and in as someone else leaves no cached data from the
  previous account in the browser.

### Admin page (`/admin`, owner only)

- No Better Auth `admin` plugin: it adds public endpoints (set any password,
  impersonate). Our own columns and owner-only server functions instead.
- Totals: users, active in 7 days, bookmarks, AI summaries.
- People table: name/email, joined, last seen, save count, AI switch,
  Block / Delete, pending invites. Counts only, never titles, URLs, tags or
  domains.
- Block: ends sessions and keeps data. Must also reject the user's extension
  tokens, which the plugin knows nothing about.
- Delete: removes the account and all its data; type the email to confirm. The
  owner cannot block or delete themself.

### AI features

- Off by default, switched on per user by the owner (on for the owner). Enforced
  on the server in `enrichBookmark`, not only by hiding the button.
- Friends use the owner's `GEMINI_API_KEY`, so `AI_KEYS_PLAN.md` is shelved.

### Confirmed additions

- 30 summaries a day per friend (UTC day, failed attempts count; no limit for
  the owner).
- "Delete my account" in Settings for friends.
- One owner account for both daily use and admin.

## Out of scope

Sharing, public profiles, teams, more roles, billing, audit log, charts, email
notifications.
