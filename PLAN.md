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
5. `drizzle.config.ts` (dialect `postgresql`, schema `./src/db/schema.ts`).
6. `src/db/index.ts` exporting the `db` instance.

**Done when:** `docker compose up -d` starts the DB and `pnpm dev` serves the default app.

## Phase 1: Save a URL and list it (no previews yet)

1. `src/db/schema.ts`: table `bookmarks` with `id` (serial PK), `url` (text, not null), `createdAt` (timestamp, default now).
2. Run `pnpm drizzle-kit push`.
3. `src/server/bookmarks.ts` with two server functions:
   - `getBookmarks` (GET): all bookmarks, newest first.
   - `addBookmark` (POST): validates the URL with `new URL()`, only allows `http:` and `https:`, then inserts it.
4. `src/routes/index.tsx`: a route whose loader calls `getBookmarks`. The page has a form (URL input + Add button) and a plain list of links. After adding, call `router.invalidate()` to refresh.

**Done when:** pasting a link and clicking Add shows it in the list, and it is still there after a page refresh. An invalid URL shows an error and nothing is saved.

## Phase 2: Fetch metadata

1. Extend the schema: add `kind` (text, `'youtube' | 'link'`), `title`, `description`, `image`, `embedUrl` (all nullable text). Re-run `drizzle-kit push`.
2. `src/server/metadata.ts` exporting `getMetadata(rawUrl)`:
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

---

## Later (do NOT build yet)

- Tags/collections and search
- Auth (needed before any public deploy)
- Import browser bookmarks (HTML export)
- Browser extension or "share to Trove" button
- Vimeo, Spotify, Twitter/X embeds
- Deploy (Dockerfile + hosting)
