# Trove browser extension

Save the page you are on to Trove without leaving it. Chrome, Edge and Firefox
(Manifest V3). It is not published to a store — load it unpacked from this
folder.

## Install in Chrome or Edge

1. In Trove, open **Settings → Browser extension** and create a token. Copy it
   (it is shown once).
2. Open `chrome://extensions` (or `edge://extensions`), turn on **Developer
   mode**, click **Load unpacked** and choose this `extension/` folder.
3. Open the extension's **Settings** (right-click the toolbar icon → Options),
   paste the token and click **Test connection**, then **Save**.
4. Open any page, click the Trove icon, pick a collection (optional) and press
   **Save to Trove**.

## Firefox

The same files run in Firefox 115+ (Manifest V3). Load it temporarily:

1. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**
   and choose `extension/manifest.json`.
2. Open the Add-ons Manager, find Trove and click **Preferences** to paste the
   token (the options page opens in a tab).
3. The popup works the same way from the toolbar.

Temporary add-ons are removed when Firefox restarts. For a permanent install,
Firefox requires the extension to be signed: submit it as **unlisted** on
[addons.mozilla.org](https://addons.mozilla.org/developers/) (free), or use
`web-ext sign` with AMO API credentials. The manifest already includes
`browser_specific_settings.gecko.id` (`trove@personal`), which signing needs.

## How it works

- The popup reads the current tab's URL and title (`activeTab` permission), then
  `POST`s it to `/api/extension/save` with `Authorization: Bearer <token>`.
- Collections come from `GET /api/extension/collections` and fill the picker.
- The token is stored in the extension's local storage (this browser, not
  synced). Revoking it in Trove Settings cuts the extension off immediately.
- `popup.js` and `options.js` use `globalThis.browser ?? globalThis.chrome`, so
  the promise-based APIs work in Firefox (`browser.*`) and Chrome (`chrome.*`).
- `host_permissions` in `manifest.json` lists the production server and
  `http://localhost:3000`. To point the extension at another address, add that
  origin there too — the browser will not let it fetch an origin it was not
  granted.
- No build step: plain HTML, CSS and JS, so the folder is exactly what the
  browser loads.

## Notes

- The extension only sends the page's URL; Trove fetches the title, image and
  description itself (the same code as the in-app form).
- Duplicates come back as `409` and are shown as "Already in Trove."