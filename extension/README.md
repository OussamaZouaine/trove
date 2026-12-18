# Trove browser extension

Save the page you are on to Trove without leaving it. Chrome, Edge and Firefox
(Manifest V3). It is not published to a store — load a build from `.output/`
unpacked.

## Build

The extension is a pnpm workspace package built with [WXT](https://wxt.dev)
(Vite + TypeScript). From the repo root:

```sh
pnpm ext:build           # Chrome/Edge -> extension/.output/chrome-mv3
pnpm ext:build:firefox   # Firefox     -> extension/.output/firefox-mv3
```

For development, `pnpm ext:dev` opens a Chrome window with the extension loaded
and reloads it when a file changes (`pnpm --filter trove-extension run dev:firefox`
does the same with Firefox).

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
`browser_specific_settings.gecko.id = trove@personal`). Load it temporarily:

1. Run `pnpm ext:build:firefox`.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**
   and choose `extension/.output/firefox-mv3/manifest.json`.
3. Open the Add-ons Manager, find Trove and click **Preferences** to paste the
   token (the options page opens in a tab).
4. The popup works the same way from the toolbar.

Temporary add-ons are removed when Firefox restarts. For a permanent install,
Firefox requires the extension to be signed: submit it as **unlisted** on
[addons.mozilla.org](https://addons.mozilla.org/developers/) (free), or use
`web-ext sign` with AMO API credentials. The manifest already includes the
add-on id that signing needs.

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
  from the entrypoints. `host_permissions` lists the production server and
  `http://localhost:3000`; to point the extension at another address, add that
  origin there too — the browser will not let it fetch an origin it was not
  granted.
- `assets/styles.css` is the shared stylesheet, imported by both entrypoints.

## Notes

- The extension only sends the page's URL; Trove fetches the title, image and
  description itself (the same code as the in-app form).
- Duplicates come back as `409` and are shown as "Already in Trove."
