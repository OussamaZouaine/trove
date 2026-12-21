# Trove

Personal app to save bookmarks, favorite YouTube videos and other links, so I don't keep dozens of tabs open (they eat RAM).

Stack: TanStack Start + Router + Query + Form, Drizzle + Postgres (docker-compose), Tailwind v4, shadcn/ui on the UI SDK base (`@ui-sdk/react` + `@ui-sdk/core`), Biome, pnpm.

## Roadmap

The build plan is in `PLAN.md` (phases 0-5). Work in order, one phase at a time, and stop to summarize after each. Don't build anything under "Later". Claude implements each phase, explained with comments.

## This is a learning project

The owner knows Next.js well but is **new to TanStack Start**. Claude writes the code, step by step (one small piece at a time, explained), and the owner learns by reading it. Do not leave `TODO(you)` tasks.

### Comments

- Explain the **why** (decisions, trade-offs, gotchas), not the what.
- Every non-trivial function/component gets a short purpose comment and how it fits in.
- Name each TanStack concept the first time it appears (server functions, loaders, `createFileRoute`, `useServerFn`, `router.invalidate()`, route context, SSR + Query, search params validation...) with a one-line `CONCEPT:` comment, and contrast it with the Next.js equivalent when useful (Server Actions, server components, `getServerSideProps`, `router.refresh()`...).
- Keep comments short and current. Remove stale ones.

### Explain, don't just do

When you make a change, say briefly which TanStack concept it uses and why. Check current docs (Context7 MCP, and the installed package types when an API is unsure) before writing TanStack/Drizzle/shadcn code, since these libraries change fast. For example, this version uses `.validator()`, not `.inputValidator()`.

## Conventions

- Routes are file-based in `src/routes`; `src/routeTree.gen.ts` is generated, never edit it by hand.
- Import alias: `#/*` maps to `src/*`.
- UI components: shadcn/ui on the **UI SDK base** (`components.json` style `ui-sdk-rhea`; add with `pnpm dlx shadcn@latest add <name>`, `shadcn` is a devDependency). Generated wrappers live in `src/components/ui/*`, use `@ui-sdk/react` + `@ui-sdk/core`, and `src/lib/utils.ts` re-exports `cn` from `cn`. `src/styles.css` keeps Trove's tokens and adds `@layer ui-sdk;` + `@import "shadcn/tailwind.css";`.
- UI SDK patterns: triggers/close buttons take `render={<Button ... />}` instead of `asChild` (content goes inside the wrapper as children); `Command` uses `onAction` for selection, and generated `CommandItem` draws its own check icon, so set `data-checked="true"` on the current row instead of adding a lucide `Check`. `Command` filters items itself unless `filter={false}` (use that for server-filtered results), and it spends Escape on clearing the query/going back before the Dialog sees it (catch Escape in a capture handler when the palette should close in one press). Keep the deliberate `biome-ignore` comments in generated wrappers when regenerating.
- DB: schema in `src/db/schema.server.ts`, connection in `src/db/index.server.ts`, Drizzle config in `drizzle.config.ts`.
- Design: the visual system lives in the Paper file "Trove Design System" (slate ink, plaster, one amethyst accent, Instrument Sans). Its tokens are mirrored in `src/styles.css` (shadcn variables plus `brand`, `butter`, `mint`). Use those tokens and utilities (`bg-brand-soft`, `text-muted-foreground`, `rounded-2xl`) instead of raw colors.
- Pages live under the pathless layout route `src/routes/_app.tsx` (sidebar + main); new pages go in `src/routes/_app/`.
- Auth: every `createServerFn` in `src/server/` (except `getSession`) MUST have `.middleware([authMiddleware])` (from `src/server/auth.ts`); a server function is a public HTTP endpoint, and the page guard in `_app.tsx` does not protect it. Pages go under `_app/` so the login guard covers them; only `sign-in` sits outside. There is one account, created with `pnpm create-user` (sign-up is disabled in `src/lib/auth.server.ts`).
- Server-only code lives in `*.server.ts` files (`db/index.server.ts`, `db/schema.server.ts`, `lib/auth.server.ts`, `server/metadata.server.ts`, `server/ssrf.server.ts`, `server/import-parse.server.ts`, `server/bookmarks.server.ts`, `server/collections.server.ts`, `server/api-tokens.server.ts`, `server/enrich.server.ts`). Files defining server functions (`src/server/*.ts`) are in the client's import graph: they may import `.server.ts` modules only inside handler bodies, and plain helpers/constants in them get bundled. TanStack Start's import protection fails the build if a server-only import survives into the browser bundle; a leak that slips through (drizzle/pg/cheerio/`node:crypto`) crashes the client entry (`Buffer is not defined`) so React never hydrates and forms reload as native GETs. Shared constants go in `src/lib/` (e.g. `lib/confirm-delete.ts`). Never import a `.server.ts` file from a component, route, or `lib/` client module.
- Browser extension: `extension/` is a pnpm workspace package built with WXT (Manifest V3, TypeScript, entrypoints in `extension/entrypoints/{popup,options}/`, shared code in `extension/lib/`). The manifest is generated from `extension/wxt.config.ts` plus entrypoints — never edit a manifest by hand. Commands: `pnpm ext:build` (Chrome/Edge → `extension/.output/chrome-mv3`), `pnpm ext:build:firefox` (→ `.output/firefox-mv3`), `pnpm ext:zip:firefox` (AMO upload zip + sources zip in `extension/.output/`), `pnpm ext:dev`, `pnpm --filter trove-extension run compile` (tsc). Firefox installs must be signed on AMO as unlisted ("On your own"); the gecko id is `trove@personal`, so updates need a higher `version` in `extension/package.json` and a new signed `.xpi`. The extension's default server is `https://trove.up.railway.app`. It authenticates with a personal access token (`api_tokens`, managed in Settings → Browser extension), not the session cookie; its endpoints are plain server routes in `src/routes/api/extension/` checking `Authorization: Bearer` (list/create collections, save a bookmark). Any new origin must be added to `host_permissions` in `extension/wxt.config.ts`. Extension brand assets live in `extension/public/`: `trove-mark.svg` (copied from `public/trove-mark.svg`, shown in the popup/options header) and `icon/{16,32,48,128}.png` rasterized from the same mark; WXT auto-discovers the size-named PNGs and adds the manifest `icons` block, so `wxt.config.ts` needs no icon list.
- Saving a bookmark goes through `saveBookmark` in `src/server/bookmarks.server.ts` (server-only, shared by the app form's `addBookmark` server function and the extension API). Change validation/duplicates/metadata there, never in only one entry point.
- Smart summaries/tags: `src/server/enrich.server.ts` (server-only) calls the Gemini Interactions API (`POST /v1beta/interactions`, `Api-Revision: 2026-05-20`, default `gemini-3.5-flash-lite` on the free tier, reads `GEMINI_API_KEY`; `store: false`), returns `missing_key`/`rate_limit`/`failed` outcomes instead of throwing. Shared batch logic is `enrichBatch`; `src/server/enrich.ts` exposes the auth-gated server functions (`getEnrichStats`, `enrichPending`) used by Settings and `scripts/enrich.ts` (`pnpm enrich --all`, `--limit=N`, `--retry-failed`, `--delay=ms`) backfills. Columns on `bookmarks`: `summary`, `tags` (`text[]`), `enrichStatus` (`pending`/`done`/`failed`, default `pending`), `enrichedAt`. Saving never waits for enrichment; failed rows only retry explicitly. YouTube URLs are sent as `{ type: "video", uri }` (no scraper); links use `safeFetch` + cheerio up to ~6000 chars and fail rather than invent if nothing readable exists.
- Themes: light is `:root` and dark is `.dark` in `src/styles.css`, same variable names. Style with tokens (`bg-card`, `text-muted-foreground`, `bg-brand-soft`), never raw colors, and a component follows the theme for free. The dark values were chosen without the Paper file (it was unreachable), so check them against Paper when it is back. The choice is stored in localStorage by `src/lib/theme.ts`.
- App shell: `src/components/app-header.tsx` is the always-visible sticky top bar (breadcrumb on the left, page actions on the right, a drawer menu on phones). Header and `<main>` both span the full space beside the sidebar with matching padding. A new page needs a line in `Crumbs` (its breadcrumb) and, if it has a main action, a branch in `HeaderActions`. Only main actions go there; the rest stay in the page toolbar. Pressing `N` (outside text fields, with no other dialog/menu open) opens `NewBookmarkDialog`; pages without a visible trigger mount it with `showTrigger={false}` so the shortcut still works.
- Home page (`src/routes/_app/index.tsx`): header shows library totals (`getBookmarkStats`: saved/videos/links) in a stat strip; the add panel puts its heading beside the full-width `AddBookmarkForm` on desktop; the bookmark grid uses up to 4 columns at `xl`.
- Quick search: `Cmd/Ctrl+K` (or the input-styled Search button above the Library group in the sidebar) opens `SearchCommand` (`src/components/search-command.tsx`, mounted once in `_app.tsx` so every page has it). It calls `searchBookmarks` (`src/server/bookmarks.ts`: same title-or-domain match as `getBookmarks` via `buildSearchFilter`, newest 8 matches, or newest 8 when the query is empty) and lists matching collections from the layout loader. `Enter` on a bookmark opens its URL in a new tab; on a collection it navigates there. It does not open over another dialog. The board's inline `SearchBox` (`?q=` in the URL) is separate and still filters the grid.
- Lint/format with `pnpm check` (Biome) before finishing a change.
- Tailwind: never write a literal bracketed class (arbitrary value/variant) in comments or text outside a real `className`; Tailwind scans all source and it breaks the build.
- Git commits: plain messages, no mention of Claude or co-author trailers.

## Multi-user plan

Not built yet. The plan for multiple accounts, Google sign-in, strict per-user data isolation and the production migration lives in `MULTI_USER_PLAN.md`.

## Deployment

- Hosted on Railway: project `strong-forgiveness` (`bd795d75-3501-446c-b61b-5e2e3cbd927c`), service `trove`, Postgres service `Postgres`, region `ams`. Live at https://trove.up.railway.app
- GitHub auto-deploy: every push to `master` builds with Railpack (`pnpm build` then `node .output/server/index.mjs`). `packageManager` is pinned in `package.json` because Railpack otherwise picks pnpm 9, which rejects `pnpm-workspace.yaml` without `packages`.
- Railway env vars on the app: `DATABASE_URL` references `${{Postgres.DATABASE_URL}}`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (must match the Railway URL), optional `GEMINI_API_KEY` (free AI Studio key; without it Settings shows Smart summaries as off) and `GEMINI_MODEL` (defaults to `gemini-3.5-flash-lite`). A new account starts on the 30-day Trial; downgrade to Free in the dashboard when it ends.
- Production has one account, created with `pnpm create-user` against the Railway DB (run it again with the same email to reset its password). To run `pnpm drizzle-kit push` or `pnpm create-user` against production, set `DATABASE_URL` to the Postgres TCP proxy URL (`railway tcp-proxy create --port 5432 --service Postgres`), then delete the proxy when done — it exposes Postgres publicly. Run `drizzle-kit push` BEFORE pushing app code that queries new columns: the previous deployment keeps serving until the new build is live, and missing columns break every bookmark query.

## Design status

The Paper file "Trove Design System" has these screens: Foundations (tokens), Components, Board screen, Collections, Import, Settings, Sign in, "Board screen · empty", "Board screen · mobile", "Board screen · list" and "Import · review".

Built in the app: the tokens in `src/styles.css`, the app shell (`_app.tsx` and `app-sidebar.tsx`), bookmark cards, the board page (paged with "Load more", Videos/Links filter, select mode for bulk moves, Grid/List layout in the `?view=` search param, one toolbar row in `PagedBookmarks`), Collections (list, detail page, rename, "Move to..." on cards), and Import (`/import`, `server/import.ts`, `server/import-parse.server.ts`). Imported rows are saved without fetching previews (`getOfflineMetadata`); the board has the empty-state layout and a phone menu (hamburger in the top bar); import can turn folders into collections, and has a review step before saving (`previewImport`: counts, per-folder opt-out).

Auth (Phase 6) is built: `/sign-in` and `/settings` exist, but were built from the design tokens because Paper was unreachable, so compare them with the "Sign in" and "Settings" screens when Paper is back.

Smart summaries and tags are built: `bookmarks.summary`/`tags`/`enrichStatus`/`enrichedAt` (schema), `server/enrich.server.ts` (Gemini Interactions API, `gemini-3.5-flash-lite`) + `server/enrich.ts` (Settings batch calls + per-bookmark `enrichBookmark`), `scripts/enrich.ts` (`pnpm enrich`), a "Smart summaries" section in Settings, the sparkles button on cards and list rows (`SummarizeBookmarkButton`), a tag filter in the board toolbar (`TagFilter`, `?tag=`, `getTags` + `getBookmarks` tag filter), and summary/tag display on cards and list rows. Live Gemini calls still need `GEMINI_API_KEY` set locally and on Railway.

Logo: custom gem-bookmark mark (`public/trove-mark.svg` for the favicon, `public/trove-logo.svg` ink or `public/trove-logo-light.svg` for the full lockup, and `TroveMark`/`Wordmark` in `src/components/trove-logo.tsx` for the app; favicon link in `src/routes/__root.tsx`). It replaces both the Paper bag icon and the old lucide `Gem` icon, so the Paper mismatch is resolved in the app's favor. Keep the SVG geometry in sync across the app files, and re-rasterize the extension icons plus copy `trove-mark.svg` into `extension/public/` when it changes.

Home page, sticky header and full-width main use the wide screen (library stat strip, tinted add panel, 4-column grid) with the `N` new-bookmark shortcut and the `Cmd/Ctrl+K` quick-search palette. Toolbar controls share a pill shape, favicon-only link cards use a compact masthead, preview images get a 1px hairline outline, and base buttons scale to 0.96 on press. Still compare spacing against Paper when it is reachable.

Work step by step, one small commit per piece, and check each change in Chrome.
