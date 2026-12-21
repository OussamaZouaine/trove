# Trove: Build Plan

Trove is a personal site to save favorite links, videos and anything else. Paste a URL and it is saved with a visual preview (an embedded player for videos, an image + title + description card for sites).

## Stack (decided, do not change)

- TanStack Start (React, TanStack Router, server functions). NOT Next.js.
- PostgreSQL 16 via Docker Compose.
- Drizzle ORM (`drizzle-orm/node-postgres`) + `drizzle-kit`.
- `cheerio` for HTML parsing.
- Tailwind CSS + shadcn/ui, simple and clean UI.
- Package manager: pnpm (the scaffold chose it, so read `npm` in the phases below as `pnpm`).

## Working rules

- Work in the phases below, **in order**. Finish one, make sure it runs, then **stop and summarize** what was done and how to verify it before starting the next.
- Small changes. One git commit per phase with a clear message.
- Simplest thing that works. No extra libraries, abstractions or features beyond the current phase.
- TanStack Start is evolving. Check the current official docs (Context7) for the exact server function API (for example `inputValidator` vs `validator`). Do not guess.
- Secrets live in `.env` (gitignored). `.env.example` is committed.
- **Learning mode** (see `CLAUDE.md`): each phase is split into setup done by Claude and `TODO(you)` tasks done by the owner, then reviewed. Track them in `TASKS.md`.

---

## Phase 0: Project setup

1. Scaffold the project: `npm create @tanstack/start@latest trove`.
2. Install: `drizzle-orm pg cheerio` and dev deps `drizzle-kit @types/pg`.
3. `docker-compose.yml` with a `postgres:16` service (`container_name: trove-db`, user `postgres`, db `trove`, port `5432:5432`, named volume `trove_data`, `restart: unless-stopped`).
4. `.env` with `DATABASE_URL`. `.env` in `.gitignore`. Also `.env.example`.
5. `drizzle.config.ts` (dialect `postgresql`, schema `./src/db/schema.server.ts`).
6. `src/db/index.server.ts` exporting the `db` instance.

**Done when:** `docker compose up -d` starts the DB and `pnpm dev` serves the default app.

## Phase 1: Save a URL and list it (no previews yet)

1. `src/db/schema.server.ts`: table `bookmarks` with `id` (serial PK), `url` (text, not null), `createdAt` (timestamp, default now).
2. Run `pnpm drizzle-kit push`.
3. `src/server/bookmarks.ts` with two server functions:
   - `getBookmarks` (GET): all bookmarks, newest first.
   - `addBookmark` (POST): validates the URL with `new URL()`, only allows `http:` and `https:`, then inserts it.
4. `src/routes/index.tsx`: a route whose loader calls `getBookmarks`. The page has a form (URL input + Add button) and a plain list of links. After adding, call `router.invalidate()` to refresh.

**Done when:** pasting a link and clicking Add shows it in the list, and it is still there after a page refresh. An invalid URL shows an error and nothing is saved.

## Phase 2: Fetch metadata

1. Extend the schema: add `kind` (text, `'youtube' | 'link'`), `title`, `description`, `image`, `embedUrl` (all nullable text). Re-run `drizzle-kit push`.
2. `src/server/metadata.server.ts` exporting `getMetadata(rawUrl)`:
   - **YouTube** (`youtube.com/watch?v=`, `youtu.be/`): get the video id. Title and author from `https://www.youtube.com/oembed?url=...&format=json`. Image `https://img.youtube.com/vi/{id}/hqdefault.jpg`. `embedUrl` is `https://www.youtube.com/embed/{id}`. `kind = 'youtube'`.
   - **Everything else:** `fetch` the page (browser-like `user-agent`, 8s timeout via `AbortSignal.timeout`), parse with cheerio. Read `og:title`, `og:description`, `og:image`. Fall back to `<title>` and `meta[name=description]`. Resolve relative image URLs against the page URL. `kind = 'link'`.
   - If the fetch fails or returns nothing useful, do NOT fail the save: fall back to the hostname as the title and a favicon (`https://www.google.com/s2/favicons?domain={host}&sz=128`) as the image.
3. `addBookmark` calls `getMetadata` and stores the result.

**Done when:** adding a YouTube link and a normal article link both save with a correct title and image, and a link to a site that blocks scraping still saves with the hostname fallback.

## Phase 3: Cards UI

1. Replace the plain list with a responsive grid of cards (1 column on mobile, 2 to 3 on desktop).
2. `youtube` cards: responsive 16:9 `<iframe>` using `embedUrl` (`allowFullScreen`, `loading="lazy"`), with the title linking to the original URL below it.
3. `link` cards: image on top (16:9, `object-cover`), title, 2-line clamped description, and the domain name. The whole card links to the URL (`target="_blank"`, `rel="noopener noreferrer"`).
4. Loading state on the Add button while saving, and error messages.
5. Handle missing images gracefully (placeholder block).

**Done when:** the page looks like a clean visual board of saved items and works on a phone-width screen.

## Phase 4: Delete

1. `deleteBookmark` server function (POST, takes the id).
2. A small delete button on each card with a confirm step.
3. Refresh the list after deleting.

**Done when:** deleted items disappear and stay gone after refresh.

## Phase 5: Hardening

1. **SSRF protection** in `getMetadata`: resolve the hostname and reject private/loopback/link-local addresses (`localhost`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, IPv6 equivalents). Also limit the response size read (for example 2 MB).
2. **Duplicates:** unique constraint on `url`. Adding an existing link shows a friendly message instead of creating a second copy.
3. Normalize URLs before saving (trim whitespace, strip common tracking params such as `utm_*`).
4. Clean error handling on every server function.

**Done when:** `http://localhost`, `http://192.168.1.1` and similar are rejected, and duplicates are blocked.

## Phase 6: Auth (sign in, protect everything, Settings)

**Decision: Better Auth** (email + password), not Clerk, Auth.js or hand-rolled. Why:
- It stores users and sessions in OUR Postgres through the Drizzle adapter, so no external service and no account to depend on.
- It has an official TanStack Start integration (a cookie plugin and a catch-all route handler).
- Hand-rolling password hashing, session cookies, CSRF and rate limiting is the classic place for subtle security bugs; a library has already been through that.
- Lucia is deprecated; Auth.js has no first-class TanStack Start support; Clerk is hosted and overkill for a personal app.

**Scope decision: single user.** The app is gated behind one account (sign-up is disabled once yours exists). Bookmarks and collections stay global, so the existing ~4,200 bookmarks need no migration. Going multi-user later means a `userId` column on `bookmarks` and `collections` and making `url` / `name` unique per user.

Steps, one commit each, check each in Chrome. Check the current Better Auth docs (Context7) before each step; the API moves.

1. **Install and configure.** `better-auth`. `src/lib/auth.server.ts`: `betterAuth` with `drizzleAdapter(db, { provider: "pg" })`, `emailAndPassword: { enabled: true, disableSignUp: true }`, and `tanstackStartCookies()` as the LAST plugin. `.env` / `.env.example`: `BETTER_AUTH_SECRET` (random, 32+ chars) and `BETTER_AUTH_URL`.
2. **Schema.** Generate the auth tables with the Better Auth CLI (`auth generate --adapter drizzle`), copy `user`, `session`, `account`, `verification` into `src/db/schema.server.ts`, then `pnpm drizzle-kit push`.
3. **Mount the handler.** `src/routes/api/auth/$.tsx` forwards GET and POST to `auth.handler`.
4. **Create your account.** A one-off script (`scripts/create-user.ts`) that creates the single user. Sign-up is disabled for the public API, so the script needs its own path (an auth instance with sign-up on, or the internal adapter). Verify what the docs allow.
5. **Session helper.** `src/server/auth.ts`: `getSession` server function and `authMiddleware` (reads request headers).
6. **Sign in page.** `src/routes/sign-in.tsx` OUTSIDE `_app` (no sidebar), built from the "Sign in" screen in Paper. Redirects to `/` when already signed in. Errors in plain words ("Wrong email or password").
7. **Gate the pages.** `_app.tsx` `beforeLoad`: no session -> `redirect` to `/sign-in`; put `user` in route context.
8. **Gate the server functions (the part people forget).** `beforeLoad` only protects pages. Every `createServerFn` is also a public HTTP endpoint, so each one (bookmarks, collections, import) must check the session itself. Use one shared middleware (`createMiddleware`) added with `.middleware([...])`, so a new function can't forget it. Verify with a logged-out `curl` (send an `Origin` header, or TanStack's built-in CSRF check answers 403 first): every endpoint must answer "Please sign in" and return no data. (TanStack puts server-function errors in a 200 response body, so it is not a 401 status.)
9. **Sign out + Settings.** Settings page from the Paper design (email, change password, sign out), user menu or Settings link in the sidebar. Resolve the "Settings in the sidebar" mismatch listed in `CLAUDE.md`.
10. **Hardening.** Rate limit sign-in (built in; enable it outside dev), secure cookies in production, `trustedOrigins`, confirm cookies are `HttpOnly` and `SameSite`.

**Done when:** a logged-out visitor can reach nothing (pages redirect, server functions return 401), you can sign in and out, and nobody can create a second account.

**Left out on purpose:** password reset by email (needs an email provider; the recovery path is the script from step 4), social login, 2FA.

---

## Phase 7: Smart summaries and tags (built)

1. Extend `bookmarks` with `summary` (text), `tags` (`text[]`), `enrich_status` (`pending` | `done` | `failed`, default `pending`) and `enriched_at` (timestamp).
2. `src/server/enrich.server.ts` (server-only): one Gemini Interactions API call per bookmark with structured JSON output `{ summary, tags }`. Links fetch up to ~6000 chars of page text through `safeFetch` + cheerio and fall back to the stored title/description; YouTube links are sent as `{ type: "video", uri }` (no transcript scraper). Outcomes are `ok`, `rate_limit`, `missing_key` or `failed`, never thrown.
3. `enrichBatch` processes up to 20 rows in id order (pending, or failed when retrying) and is used by `scripts/enrich.ts` (`pnpm enrich`, with `--all`, `--limit`, `--retry-failed`, `--delay`). `src/server/enrich.ts` exposes `getEnrichStats` (Settings counts) and `enrichBookmark` (one bookmark from its card/row).
4. Settings gets a "Smart summaries" section with pending/done/failed counts (the batch button was removed; summarizing is per bookmark); cards and list rows show the summary and tags.
5. Each card and list row has a sparkles button that summarizes that single bookmark (`enrichBookmark` in `server/enrich.ts`), and the board toolbar has a searchable tag filter backed by `getTags` and `getBookmarks`'s `tag` parameter (stored in `?tag=`).
6. Saving a bookmark never blocks on Gemini: new rows default to `pending`.

**Done when:** setting `GEMINI_API_KEY` enables Settings → Smart summaries, a click (or `pnpm enrich`) writes a summary and tags to the bookmark row, and they show on the card/list row.

---

## Later (do NOT build yet)

- Tags/collections and search
- Multi-user accounts (Phase 6 is single-user)
- Import browser bookmarks (HTML export)
- Browser extension or "share to Trove" button
- Vimeo, Spotify, Twitter/X embeds
- Deploy (Dockerfile + hosting)
