# Trove browser extension

Save the page you are on to Trove without leaving it. Chrome, Edge and Firefox
(Manifest V3). Chrome/Edge load the unpacked build from `.output/`; Firefox
needs a signed copy so it stays installed across restarts (see below).

## Build

The extension is a package built with [WXT](https://wxt.dev) (Vite/Rolldown +
TypeScript). The popup and options pages are React 19 components styled with
Tailwind CSS v4 and shadcn/ui components on the UI SDK base (the same design
tokens and Inter and Nunito fonts as the app). WXT bundles the entrypoints,
minifies the production output, and generates `manifest.json` from
`wxt.config.ts` plus the entrypoint folders.

From the repo root (pnpm workspace):

```sh
pnpm ext:build           # Chrome/Edge -> extension/.output/chrome-mv3
pnpm ext:build:firefox   # Firefox     -> extension/.output/firefox-mv3
pnpm ext:zip:firefox     # Firefox zip + sources zip for AMO signing
```

For development, `pnpm ext:dev` opens a Chrome window with the extension loaded
and reloads it when a file changes (`pnpm --filter trove-extension run dev:firefox`
does the same with Firefox).

### Build from the source-only zip (AMO review)

The AMO sources zip contains `package.json`, `package-lock.json`,
`scripts/build-amo.mjs`, `components.json`, and the hand-written source
(`entrypoints/`, `components/`, `lib/`, `assets/`, `public/`, `wxt.config.ts`,
`tsconfig.json`). It does not contain compiled or minified source or
`node_modules`. WXT bundles/minifies the entrypoints during the build and
generates `manifest.json` from `wxt.config.ts` plus the entrypoint folders.

**Build environment:** any 64-bit OS with Node.js 22+ (tested locally on
Windows 11 and should work unchanged in AMO's Linux Ubuntu 24.04 arm64 review
environment). No system packages, compilers, or browser are needed. Internet
access to the npm registry is needed to download the locked build dependencies.

**Programs and versions:**

- Node.js 24.x LTS (WXT requires Node 22+; built locally with Node 26.13.0).
  Install from https://nodejs.org/en/download or with nvm:
  `nvm install 24 && nvm use 24`. Check with `node -v`.
- npm 11.x, included with Node.js 24 (`npm -v`). No global npm packages.
- Build dependencies: WXT 0.21.5, `@wxt-dev/module-react`, React 19,
  TypeScript 6.0.3 (with Vite/Rolldown), Tailwind CSS v4 (`@tailwindcss/vite`),
  shadcn/ui on the UI SDK base (`@ui-sdk/react`, `@ui-sdk/core`) and the
  `@fontsource-variable` fonts, installed into `node_modules` from `package.json` /
  `package-lock.json`.

**Step-by-step build:**

1. Unzip the source package into a clean folder.
2. Open a terminal in that folder (the one containing `package.json`).
3. Run `npm run build:amo`.

`build:amo` is the build script and runs every step: it runs `npm ci`
(`npm install --no-audit --no-fund` if no lockfile is present), then
`npm run zip:firefox` (`wxt zip -b firefox`). `npm ci` installs the exact
dependency versions from `package-lock.json`.

The output is an exact copy of the uploaded add-on:

- `.output/trove-extension-0.5.0-firefox.zip` — rebuilt upload package
- `.output/firefox-mv3/` — unpacked build including generated `manifest.json`

Equivalent manual steps are `npm ci` followed by `npm run zip:firefox`.
`npm run build:firefox` only builds the unpacked copy.

## Install in Chrome or Edge

1. In Trove, open **Settings → Browser extension** and create a token. Copy it
   (it is shown once).
2. Run `pnpm ext:build`.
3. Open `chrome://extensions` (or `edge://extensions`), turn on **Developer
   mode**, click **Load unpacked** and choose `extension/.output/chrome-mv3`.
4. Right-click the Trove toolbar icon → **Options**, paste the token and click
   **Connect**.
5. Open any page and click the Trove icon (or press `Alt+Shift+K`).

Right-click a page or a link and pick **Save to Trove** to save it straight into the last collection you used; a mark on the toolbar icon says how it went.
   - Click a collection, or press its number (`0` for none), to save there.
   - **Enter** saves to the one used last; **Ctrl+Enter** (or Ctrl+click) also
     closes the tab.
   - Type to filter, then **Enter** saves to the first match, or creates the
     collection and saves into it.

Reloading after a code change: run `pnpm ext:build` again, then click the reload
icon on the extension's card in `chrome://extensions`.

## Firefox

The Firefox build is the same code with a Firefox manifest (it adds
`browser_specific_settings.gecko.id = trove@personal`). Firefox removes
temporary add-ons loaded via `about:debugging` when it restarts, so to keep
Trove in Firefox permanently you need a copy signed by Mozilla (free).

The manifest declares the data the extension transmits (`browsingActivity` for
the current page URL and `authenticationInfo` for the Trove token), which AMO
requires for new extensions. It targets Firefox 142+ (the first Android
release that supports `data_collection_permissions`) so Firefox shows its
built-in data-collection consent prompt.

### Sign and install permanently

1. Build the upload package (the version comes from `extension/package.json`):

   ```sh
   pnpm ext:zip:firefox
   ```

   This writes to `extension/.output/`:
   - `trove-extension-0.5.0-firefox.zip` — the add-on to upload
   - `trove-extension-0.5.0-sources.zip` — source code, if AMO asks for it

2. Go to [addons.mozilla.org/developers](https://addons.mozilla.org/developers/),
   sign in with a free Mozilla account and click **Submit a New Add-on**.
3. Choose **On your own** (unlisted / self-distributed — not shown publicly),
   then upload `trove-extension-0.5.0-firefox.zip`.
4. AMO asks whether to submit source code because the output is minified —
   choose **Yes**. Upload `trove-extension-0.5.0-sources.zip` and paste:

   > The extension is built with WXT 0.21.5 (Vite/Rolldown + TypeScript 6.0.3)
   > and React 19, Tailwind CSS v4 and shadcn/ui on the UI SDK base. The output
   > is bundled and minified, so the source package is provided for review.
   > Unzip the source, then run:
   > 1. `npm install` (Node.js 24, npm 11)
   > 2. `npm run zip:firefox`
   >
   > This rebuilds `trove-extension-0.5.0-firefox.zip` in `.output/`. The unpacked
   > build is in `.output/firefox-mv3/`. `npm run build:firefox` builds only the
   > unpacked copy. WXT bundles/minifies `entrypoints/*` and generates
   > `manifest.json` from `wxt.config.ts`. The two "Unsafe assignment to
   > innerHTML" validation warnings come from React DOM's built-in
   > `dangerouslySetInnerHTML` handling; the extension never uses
   > `dangerouslySetInnerHTML` or `innerHTML`.

   Give the add-on the name `Trove`, a short summary and select Firefox desktop,
   then submit.
5. AMO validates and signs it, then emails you. Open the add-on in the
   Developer Hub → latest version → **View All** and download the signed
   `.xpi` (the file ends in `-an+fx.xpi`).
6. In Firefox open `about:addons`. Make sure the temporary copy loaded via
   `about:debugging#/runtime/this-firefox` is removed first, then use the gear
   icon → **Install Add-on From File...** and pick the signed `.xpi`.
7. Open the add-on's **Preferences** (or right-click the Trove toolbar icon →
   **Options**), keep Server URL `https://trove.up.railway.app`, paste the
   token from **Settings → Browser extension**, click **Save** and then
   **Test connection**.

The signed add-on stays installed across Firefox restarts and updates. Keep the
signed `.xpi` as a backup — installing it again restores the add-on.

### Stash tabs (0.6.0, sorting desk in 0.7.0)

"Stash all tabs…" in the popup opens a page listing this window's web tabs
(pinned ones and Trove's own left out) as cards beside folders for the
collections (`entrypoints/stash/desk.tsx`): pick cards, then click a folder,
press its number (0 is none) or drag; Shift picks a range, clicking a site name
picks all its tabs, and ✕ leaves a tab open and unsaved. It
saves them one by one and closes only those confirmed saved. It asks for the
`tabs` permission the first time, not at install. The closing rules are in
`lib/stash.ts` (`node --test extension/lib/stash.test.ts`).

### Updating later

1. Bump `version` in `extension/package.json`.
2. Run `pnpm ext:zip:firefox` and `pnpm --filter trove-extension exec wxt zip`.
3. Upload the Firefox zip as a new version of the same add-on on the Developer
   Hub (keep the `trove@personal` id) and download the signed `.xpi`.
4. On GitHub, **Releases → Draft a new release**, tag it `v<version>`, attach
   the signed `.xpi` and the `-chrome.zip`, and publish.

No redeploy: within a few minutes Settings offers the new files, and Firefox
installs from 0.5.0 on update themselves through `/extension/updates.json`
(Firefox checks about once a day; **Check for Updates** in `about:addons` forces
it). Chrome and Edge loaded unpacked must be replaced by hand.

If you prefer signing from the terminal, create AMO API keys at
[addons.mozilla.org/developers/credentials](https://addons.mozilla.org/developers/credentials),
set `FIREFOX_JWT_ISSUER` and `FIREFOX_JWT_SECRET`, then run
`wxt submit --firefox-channel=unlisted` with `--firefox-zip` and
`--firefox-sources-zip` pointing at the two files above.

### Temporary development load

1. Run `pnpm ext:build:firefox`.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**
   and choose `extension/.output/firefox-mv3/manifest.json`.
3. Open the Add-ons Manager, find Trove and click **Preferences** to paste the
   token (the options page opens in a tab).

Temporary add-ons disappear when Firefox restarts; the signed copy above stays.

## How it works

- `entrypoints/popup/` is the toolbar popup (React, `main.tsx`): it reads the
  current tab's URL and title (`activeTab` permission), lets you pick or create
  a collection, then `POST`s them to `/api/extension/save` with
  `Authorization: Bearer <token>`.
- `POST /api/extension/collections` creates a collection from the popup's **Create**
  tile. It uses the same name rules as the app's dialog and returns `409` when
  the name is taken.
- `entrypoints/options/` is the settings page (React, `main.tsx`): server URL
  and token, validated with `GET /api/extension/collections`
  before **Connect** stores them.
- `lib/api.ts` holds the storage and API calls both pages share.
- `lib/theme.ts` applies the OS light/dark preference by toggling `.dark` on
  `<html>`; `lib/utils.ts` is the `cn` class helper.
- `components/ui/` holds the shadcn/ui wrappers (`button`, `input`, `label`) copied from the app's `src/components/ui/` and built on the UI SDK
  base. The extension is self-contained, so update these copies when the app's
  wrappers change.
- The token is stored in the extension's local storage (this browser, not
  synced). Revoking it in Trove Settings cuts the extension off immediately.
- `wxt.config.ts` builds the manifest (name, description, permissions,
  `host_permissions`, Firefox block), registers the React module
  (`@wxt-dev/module-react`) and the Tailwind Vite plugin, and WXT adds the popup
  and options pages from the entrypoints. `host_permissions` lists the live
  server (`https://trove.up.railway.app`) and `http://localhost:3000`; to point
  the extension at another address, add that origin there too — the browser
  will not let it fetch an origin it was not granted.
- `assets/styles.css` is the shared Tailwind v4 stylesheet, imported by both
  entrypoints. It mirrors the app's design tokens from `src/styles.css` (shadcn
  variables plus `brand`, `butter`, `mint`) and the light/dark blocks; keep the
  two in sync when tokens change.
- Inter and Nunito come from the `@fontsource-variable` packages, so the popup
  never waits on the network for a font.
- `public/trove-mark.svg` is the Trove logo shown in the popup and options
  header. `public/icon/{16,32,48,128}.png` are the toolbar and extension-page
  icons rasterized from the app's `public/trove-mark.svg`; WXT discovers PNGs
  named by size there and writes the manifest's `icons` block automatically.

## Notes

- The extension only sends the page's URL; Trove fetches the title, image and
  description itself (the same code as the in-app form).
- Duplicates come back as `409` and are shown as "Already in Trove."
