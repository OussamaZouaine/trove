# Trove

Trove is a personal library for bookmarks, videos and other links — one quiet place to keep everything that would otherwise sit in dozens of open browser tabs. Paste a URL and Trove saves it with a preview: an embedded player for YouTube, and an image, title and description card for other sites.

It is private and invite-only: a deployed copy shows nothing but the sign-in and privacy pages to anyone without an account.

- **Live app:** https://trove.up.railway.app
- **Build plan:** [PLAN.md](./PLAN.md) — the project was built step by step as a way to learn [TanStack Start](https://tanstack.com/start).

## Features

### Saving links

- Paste a link with or without `https://`. Trove fetches its title, description and image (Open Graph tags, with `<title>` and meta description as fallbacks) and saves it as a card.
- YouTube links are recognised from `youtube.com/watch?v=` and `youtu.be/` URLs. They show a thumbnail, and clicking it plays the video in a dialog. The player is only created while the dialog is open, so a large board stays light and closing the dialog stops playback.
- Pages that cannot be fetched or block scraping still save: they fall back to the site's hostname and favicon.
- Duplicate links are blocked, tracking parameters (`utm_*`, `fbclid`, ...) are stripped before saving, and links to private or local addresses are refused (SSRF protection: hostname resolution checks, capped redirects and page size).

### Browser extension

- A small Chrome/Edge/Firefox extension in [`extension/`](./extension), built with [WXT](https://wxt.dev), saves the current page (and optionally a collection) from the toolbar. It authenticates with a personal access token created in **Settings → Browser extension**; the token can be revoked there and is stored only in the browser. See [`extension/README.md`](./extension/README.md) for building and loading it.

### Finding things

- **Collections:** group bookmarks into collections, open a collection's own page, rename or delete it. Move one bookmark from its card, or select several and move them together. Folder pickers are searchable, and each card on the board shows the collection it belongs to.
- **Search and filter:** search by title or site domain (case-insensitive) from the board or a collection page, and combine it with the All / Videos / Links type filter. Both live in the URL (`?q=figma`, `?kind=video`, `?view=list`), so views can be bookmarked or shared with yourself.
- **Layout:** switch between a grid of cards and a compact list. The board loads 24 bookmarks at a time with "Load more", so thousands of links stay fast.
- **Responsive UI:** a sticky top bar holds the breadcrumb and the current page's main actions (new bookmark, new collection, and on a collection page: save into it, delete it). On phones it collapses into a menu drawer.

### Import and export

- **Import** a browser bookmarks export (HTML file) at `/import`. Rows are saved without fetching previews, so large files import quickly. Repeats and non-web links are skipped and counted, and you review a summary before saving: per-folder counts and the option to turn each folder into a collection.
- **Export** everything from Settings as a standard bookmarks HTML file — collections become folders — which Import can read back.

### Smart summaries and tags

- Add a free [Google AI Studio](https://aistudio.google.com/apikey) key as `GEMINI_API_KEY` and Trove can summarize and tag saved bookmarks with Gemini (`gemini-3.5-flash-lite`, free tier). Links are read up to ~1,500 words (SSRF-safe); pages that can't be read fall back to their saved title and description, and are marked failed rather than given invented details when there is nothing real to work from. YouTube links are sent to Gemini as video input, so no transcript scraping is needed.
- **Settings → Smart summaries** shows pending / done / failed counts (and whether the Gemini key is set). The sparkles button on any card or list row summarizes that one bookmark. To backfill the owner's bookmarks run `pnpm enrich` in a terminal (`--all`, `--limit=20`, `--retry-failed`, `--delay=4500`).
- **Filter by tag** in the board toolbar opens a searchable list of every generated tag with counts; the chosen tag lives in the URL (`?tag=...`) and combines with the type and search filters.
- Saving a bookmark never waits for Gemini: new rows start pending, and failed rows are only retried when you ask. Requests are stateless on Google's side (`store: false`).

### Settings and security

- Every page redirects to `/sign-in` when logged out, and every server function checks the session, because server functions are public HTTP endpoints.
- One owner account, created with a script (`pnpm create-user`), plus friends the owner invites on `/admin`, who sign in with Google (needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`). There is no public sign-up. Everyone has a private library; the admin page shows counts only.
- Choose Light, Dark or System theme in Settings; the choice is remembered per device.
- Delete all bookmarks from Settings behind a typed `DELETE` confirmation (checked on the server too). Collections are kept, empty.

## Tech stack

- [TanStack Start](https://tanstack.com/start) (React 19, TanStack Router, Query and Form, server functions)
- PostgreSQL 16 + [Drizzle ORM](https://orm.drizzle.team) (`drizzle-orm/node-postgres`)
- [Better Auth](https://www.better-auth.com) for email + password sign-in, with sessions stored in Postgres
- Tailwind CSS v4 + [shadcn/ui](https://ui.shadcn.com) and lucide icons
- `cheerio` for reading page metadata
- [WXT](https://wxt.dev) + Vite for the browser extension (a pnpm workspace package)
- Vite, Nitro, Biome for lint/format, pnpm as package manager

## Getting started

Prerequisites: Node.js 22+, [pnpm](https://pnpm.io), and Docker (for the local Postgres).

```bash
pnpm install
cp .env.example .env        # set POSTGRES_PASSWORD and a random BETTER_AUTH_SECRET
docker compose up -d        # starts Postgres 16 in container trove-db
pnpm drizzle-kit push       # creates the tables from src/db/schema.server.ts
pnpm create-user            # creates the owner account (asks for email + password)
pnpm dev                    # http://localhost:3000
```

On Windows PowerShell, copy the env file with `Copy-Item .env.example .env`. Then sign in at http://localhost:3000 with the email and password you entered.

A database from before invites has no owner after `drizzle-kit push`. Mark your account once: `UPDATE "user" SET role = 'owner', ai_enabled = true WHERE email = 'you@example.com';`

### Environment variables

| Variable | Purpose |
| --- | --- |
| `POSTGRES_PASSWORD` | Password for the local Docker Postgres (used by `docker-compose.yml`) |
| `DATABASE_URL` | Postgres connection string, e.g. `postgres://postgres:<password>@localhost:5432/trove` |
| `BETTER_AUTH_SECRET` | Signs session cookies. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
| `BETTER_AUTH_URL` | Public address of the app; `http://localhost:3000` locally |
| `GEMINI_API_KEY` | Optional; free Google AI Studio key for smart summaries and tags. Leave empty to keep the feature off |
| `YOUTUBE_API_KEY` | Optional; YouTube Data API v3 key for video lengths and channel lookups on the Today page |
| `GEMINI_MODEL` | Optional; overrides the Gemini model (defaults to `gemini-3.5-flash-lite`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional; Google sign-in for invited friends. Redirect URI: `<BETTER_AUTH_URL>/api/auth/callback/google` |

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server on port 3000 |
| `pnpm build` / `pnpm start` | Production build / run the built server (`.output/server/index.mjs`) |
| `pnpm check` | Biome lint + format check |
| `pnpm drizzle-kit push` | Sync the database with `src/db/schema.server.ts` |
| `pnpm create-user` | Create the owner account, or reset its password (run it in a real terminal so the password is not echoed) |
| `pnpm enrich` | Summarize and tag pending bookmarks with Gemini (`--all`, `--limit=20`, `--retry-failed`, `--delay=4500`) |
| `pnpm generate-routes` | Regenerate `src/routeTree.gen.ts` from `src/routes` |
| `pnpm ext:build` / `pnpm ext:build:firefox` | Build the browser extension into `extension/.output/chrome-mv3` / `firefox-mv3` |
| `pnpm ext:zip:firefox` | Build the Firefox zip and sources zip in `extension/.output/` for AMO signing |
| `pnpm ext:dev` | Run the extension in Chrome with auto-reload |

## Deployment

Trove is deployed on [Railway](https://railway.com) (region `ams`, app and Postgres services in one project). Every push to `master` on [OussamaZouaine/trove](https://github.com/OussamaZouaine/trove) auto-deploys: Railpack runs `pnpm build` and starts `node .output/server/index.mjs`.
App environment variables on Railway:

- `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (Railway's reference to the Postgres service)
- `BETTER_AUTH_SECRET` (a fresh random secret)
- `BETTER_AUTH_URL` = the public Railway URL
- `GEMINI_API_KEY` = optional free Google AI Studio key for smart summaries/tags (`GEMINI_MODEL` optional, defaults to `gemini-3.5-flash-lite`)

To push the schema or create/reset the account on Railway, open the Postgres public TCP proxy (`railway tcp-proxy create --port 5432 --service Postgres`), point `DATABASE_URL` at the proxy URL, and run `pnpm drizzle-kit push --force` or `pnpm create-user` locally. Delete the proxy afterwards — it exposes the database to the internet.

## Project structure

```
src/
  routes/            file-based routes (routeTree.gen.ts is generated)
    _app.tsx         layout route: sidebar + main area for everything in _app/
    _app/            pages behind the login guard: board, collections, import, settings
    sign-in.tsx      sign-in page (outside _app, no sidebar)
    api/auth/        catch-all endpoint that serves Better Auth
    api/extension/   token-authenticated endpoints for the browser extension
  server/            server functions (callable from the browser) and server-only helpers (`.server.ts`)
    auth.ts          getSession and authMiddleware (required on every server function)
    api-tokens.ts    personal access tokens for the browser extension
    api-tokens.server.ts  token hashing/lookup helpers (server-only)
    bookmarks.ts     server functions: list, add, delete, delete all
    bookmarks.server.ts  shared bookmark insert (used by the form and the extension API)
    enrich.ts        server functions: enrichment counts and batch run for Settings
    enrich.server.ts Gemini summary/tag generation and batching (server-only)
    collections.ts   server functions: collections and moving bookmarks into them
    import.ts        bulk import of a bookmarks file
    import-parse.server.ts  parses the exported HTML into a clean link list
    export.ts        builds the bookmarks HTML file for download
    metadata.server.ts  builds the preview for a URL (YouTube + Open Graph)
    ssrf.server.ts   blocks private addresses, limits redirects and page size
    url.ts           URL cleaning and normalization
    errors.ts        user-facing vs internal errors
  lib/               auth.server.ts (Better Auth config, server only), auth-client.ts (browser), theme.ts
  db/                Drizzle schema and connection (`*.server.ts`)
  components/        app components (cards, rows, sidebar, header, dialogs, pickers, toolbar)
    ui/              shadcn/ui components
  styles.css         design tokens and Tailwind entry
scripts/
  create-user.ts     creates the owner account or resets its password
  enrich.ts          backfills summaries and tags for pending bookmarks
extension/           Chrome/Edge/Firefox extension (WXT, workspace package), see its README
```

The visual system uses a small set of design tokens (slate ink, plaster, one amethyst accent, Instrument Sans) defined in `src/styles.css` as shadcn variables plus `brand`, `butter` and `mint`. Components style with those tokens, so light and dark themes work without per-component color code.

## Adding components

Add shadcn/ui components with:

```bash
pnpm dlx shadcn@latest add <name>
```
