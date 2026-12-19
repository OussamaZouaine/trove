# Trove browser extension

Save the page you are on to Trove without leaving it. Chrome, Edge and Firefox
(Manifest V3). Chrome/Edge load the unpacked build from `.output/`; Firefox
needs a signed copy so it stays installed across restarts (see below).

## Build

The extension is a package built with [WXT](https://wxt.dev) (Vite/Rolldown +
TypeScript). It bundles the popup and options entrypoints, minifies the
production output, and generates `manifest.json` from `wxt.config.ts` plus the
entrypoint folders.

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

The AMO sources zip contains this extension folder on its own. With Node.js 24
and npm 11 (any Node 22+ should work), unzip it, open a terminal in the unzipped
folder and run:

```sh
npm install
npm run zip:firefox
```

`npm run zip:firefox` rebuilds `.output/trove-extension-0.1.0-firefox.zip` (and
an unpacked copy in `.output/firefox-mv3/`). `npm run build:firefox` only writes
the unpacked copy. WXT, Vite/Rolldown and TypeScript are installed by
`npm install` from `package.json`.

## Install in Chrome or Edge

1. In Trove, open **Settings → Browser extension** and create a token. Copy it
   (it is shown once).
2. Run `pnpm ext:build`.
3. Open `chrome://extensions` (or `edge://extensions`), turn on **Developer
   mode**, click **Load unpacked** and choose `extension/.output/chrome-mv3`.
4. Right-click the Trove toolbar icon → **Options**, paste the token and click
   **Test connection**, then **Save**.
5. Open any page, click the Trove icon, pick a collection (optional) and press
   **Save to Trove**.

Reloading after a code change: run `pnpm ext:build` again, then click the reload
icon on the extension's card in `chrome://extensions`.

## Firefox

The Firefox build is the same code with a Firefox manifest (it adds
`browser_specific_settings.gecko.id = trove@personal`). Firefox removes
temporary add-ons loaded via `about:debugging` when it restarts, so to keep
Trove in Firefox permanently you need a copy signed by Mozilla (free).

The manifest declares the data the extension transmits (`browsingActivity` for
the current page URL and `authenticationInfo` for the Trove token), which AMO
requires for new extensions. It targets Firefox 140+ so Firefox shows its
built-in data-collection consent prompt.

### Sign and install permanently

1. Build the upload package (the version comes from `extension/package.json`):

   ```sh
   pnpm ext:zip:firefox
   ```

   This writes to `extension/.output/`:
   - `trove-extension-0.1.0-firefox.zip` — the add-on to upload
   - `trove-extension-0.1.0-sources.zip` — source code, if AMO asks for it

2. Go to [addons.mozilla.org/developers](https://addons.mozilla.org/developers/),
   sign in with a free Mozilla account and click **Submit a New Add-on**.
3. Choose **On your own** (unlisted / self-distributed — not shown publicly),
   then upload `trove-extension-0.1.0-firefox.zip`.
4. AMO asks whether to submit source code because the output is minified —
   choose **Yes**. Upload `trove-extension-0.1.0-sources.zip` and paste:

   > The extension is built with WXT 0.21.5 (Vite/Rolldown + TypeScript 6.0.3).
   > Unzip the source, then run:
   > 1. `npm install` (Node.js 24, npm 11)
   > 2. `npm run zip:firefox`
   >
   > This rebuilds `trove-extension-0.1.0-firefox.zip` in `.output/`. The unpacked
   > build is in `.output/firefox-mv3/`. `npm run build:firefox` builds only the
   > unpacked copy. WXT bundles/minifies `entrypoints/*` and generates
   > `manifest.json` from `wxt.config.ts`.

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

### Updating later

Unlisted add-ons don't auto-update. Bump `version` in `extension/package.json`,
run `pnpm ext:zip:firefox`, upload the new zip as a new version of the same
add-on on the Developer Hub (keep the `trove@personal` id), download the newly
signed `.xpi` and install it over the old one. The token stored in the
extension carries over.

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

- `entrypoints/popup/` is the toolbar popup: it reads the current tab's URL and
  title (`activeTab` permission), lets you pick a collection, then `POST`s them
  to `/api/extension/save` with `Authorization: Bearer <token>`.
- `entrypoints/options/` is the settings page: server URL and token, validated
  with `GET /api/extension/collections` via **Test connection**.
- `lib/api.ts` holds the storage and API calls both pages share.
- The token is stored in the extension's local storage (this browser, not
  synced). Revoking it in Trove Settings cuts the extension off immediately.
- `wxt.config.ts` builds the manifest (name, description, permissions,
  `host_permissions`, Firefox block) and WXT adds the popup and options pages
  from the entrypoints. `host_permissions` lists the live server
  (`https://trove.up.railway.app`) and `http://localhost:3000`; to point the
  extension at another address, add that origin there too — the browser will
  not let it fetch an origin it was not granted.
- `assets/styles.css` is the shared stylesheet, imported by both entrypoints.

## Notes

- The extension only sends the page's URL; Trove fetches the title, image and
  description itself (the same code as the in-app form).
- Duplicates come back as `409` and are shown as "Already in Trove."
