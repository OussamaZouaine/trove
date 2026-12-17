# Trove

A personal place to save links and favorite videos, so I don't keep dozens of
browser tabs open (they eat RAM). Paste a URL and Trove saves it with a preview:
an embedded player for YouTube, an image + title + description card for other
sites.

The step-by-step roadmap is in [PLAN.md](./PLAN.md).

## Stack

- [TanStack Start](https://tanstack.com/start) (React, TanStack Router, server functions)
- PostgreSQL 16 (Docker Compose) + [Drizzle ORM](https://orm.drizzle.team)
- Tailwind CSS v4 + shadcn/ui
- `cheerio` for reading page metadata
- [Better Auth](https://www.better-auth.com) for sign-in (email + password, sessions in Postgres)
- Biome for lint/format, pnpm as package manager

## What it does

- Paste a link (with or without `https://`) and it is saved with a preview.
- YouTube links show their thumbnail; clicking it opens the video in a dialog (grid cards and list rows alike). The player is created only while the dialog is open, so a big board stays light and closing it stops the video.
- Other links show the page's image, title and description (falling back to the site's favicon).
- Filter by type (All / Videos / Links) via the URL, e.g. `/?kind=video`.
- Search by title or site (the domain, not the path) from the board or a collection page, e.g. `/?q=figma`. It works together with the type filter and is case-insensitive. Each card on the board shows the collection it is in.
- Import a browser bookmarks export (HTML) at `/import`. Links are saved without fetching previews, so a big file imports fast; repeats and non-web links are skipped and counted. Optionally each folder in the file becomes a collection.
- Collections: group bookmarks, open a collection's page, move one bookmark from its card or many at once with "Select". The board loads 24 bookmarks at a time ("Load more"), so thousands of links stay fast.
- Private by default: every page redirects to `/sign-in` and every server function checks the session. There is exactly one account (public sign-up is off); `/settings` has change password and sign out.
- A sticky top bar with a breadcrumb and the current page's main actions (New bookmark, New collection, and on a collection page: save into it, delete it). On phones it holds a menu drawer.
- Light, Dark or System theme, chosen in Settings and remembered per device.
- Export everything from Settings as a standard bookmarks HTML file (collections become folders), which Import reads back.
- Delete all bookmarks from Settings, behind a dialog that makes you type DELETE (the server checks the word too). Collections stay, empty.
- Duplicates are blocked, tracking params (`utm_*`, `fbclid`...) are stripped, and links to private or local addresses are refused (SSRF protection).

## Getting started

```bash
pnpm install
cp .env.example .env        # set the Postgres password and a random BETTER_AUTH_SECRET
docker compose up -d        # starts Postgres (container: trove-db)
pnpm drizzle-kit push       # creates the tables from src/db/schema.ts
pnpm create-user            # asks for your email + password (the one account)
pnpm dev                    # http://localhost:3000
```

## Deployment

Deployed on Railway: https://trove-production-405a3545.up.railway.app (project `strong-forgiveness`, region `ams`, app + Postgres services). Every push to `master` auto-deploys from [OussamaZouaine/trove](https://github.com/OussamaZouaine/trove).

- App env vars: `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` = the Railway URL.
- To sync the schema or create the account on Railway, set `DATABASE_URL` to the Postgres public TCP proxy URL (`railway tcp-proxy list --service Postgres`) and run `pnpm drizzle-kit push --force` / `pnpm create-user` locally. Remove the TCP proxy when done.

## Scripts

| Command | What it does |
| ------- | ------------ |
| `pnpm dev` | Dev server on port 3000 |
| `pnpm build` / `pnpm start` | Production build / run it |
| `pnpm check` | Biome lint + format check |
| `pnpm drizzle-kit push` | Sync the DB with `src/db/schema.ts` |
| `pnpm create-user` | Create the one account, or reset its password (run it in a real terminal) |

## Project layout

```
src/
  routes/       file-based routes (routeTree.gen.ts is generated, don't edit)
    _app.tsx    layout route: sidebar + main area for everything in _app/
    _app/       pages (behind the login guard)
    sign-in.tsx the sign-in page (outside _app, no sidebar)
    api/auth/   catch-all endpoint that serves Better Auth
  server/       code that runs only on the server
    bookmarks.ts  server functions: list, add, delete
    collections.ts  server functions: collections and moving bookmarks into them
    import.ts     server function: bulk import of a bookmarks file
    import-parse.ts  parses the exported HTML into a clean link list
    export.ts     server function: builds the bookmarks HTML file for download
    metadata.ts   builds the preview for a URL
    ssrf.ts       blocks private addresses, limits redirects and page size
    url.ts        URL cleaning and normalization
    errors.ts     user-facing vs internal errors
    auth.ts       getSession and authMiddleware (required on every server function)
  lib/          auth.ts (Better Auth config, server only), auth-client.ts (browser)
  db/           Drizzle schema and db client
scripts/        create-user.ts: creates the one account or resets its password
  components/   app components (bookmark card and row, sidebar, video dialog, delete dialogs)
    ui/         shadcn components
```

Add shadcn components with `pnpm dlx shadcn@latest add <name>`.
