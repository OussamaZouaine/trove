# Trove browser extension

Save the page you are on to Trove without leaving it. Chrome and Edge (both
Chromium, Manifest V3); it is not packaged for the Chrome Web Store — load it
unpacked from this folder.

## Install

1. In Trove, open **Settings → Browser extension** and create a token. Copy it
   (it is shown once).
2. Open `chrome://extensions` (or `edge://extensions`), turn on **Developer
   mode**, click **Load unpacked** and choose this `extension/` folder.
3. Open the extension's **Settings** (right-click the toolbar icon → Options),
   paste the token and click **Test connection**, then **Save**.
4. Open any page, click the Trove icon, pick a collection (optional) and press
   **Save to Trove**.

## How it works

- The popup reads the current tab's URL and title (`activeTab` permission), then
  `POST`s it to `/api/extension/save` with `Authorization: Bearer <token>`.
- Collections come from `GET /api/extension/collections` and fill the picker.
- The token is stored in `chrome.storage.local` (this browser, not synced).
  Revoking it in Trove Settings cuts the extension off immediately.
- `host_permissions` in `manifest.json` lists the production server and
  `http://localhost:3000`. To point the extension at another address, add that
  origin there too — Chrome will not let it fetch an origin it was not granted.
- No build step: plain HTML, CSS and JS, so the folder is exactly what Chrome
  loads.

## Notes

- The extension only sends the page's URL; Trove fetches the title, image and
  description itself (the same code as the in-app form).
- Duplicates come back as `409` and are shown as "Already in Trove."
- Firefox uses a different manifest (`browser_specific_settings`, `browser.*`
  APIs); porting it is a later step.
