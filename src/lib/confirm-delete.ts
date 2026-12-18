// The word typed in Settings to confirm deleting every bookmark. It lives in
// `lib/` because both sides need it: the settings dialog in the browser, and
// the server function that checks it again.
//
// Values the browser and the server both need belong in `lib/`, never in a
// `server/*` module. `server/*` modules are in the client's import graph when
// they define server functions, so anything server-only they keep at the top
// level (drizzle, cheerio, node:crypto) leaks into the browser bundle and can
// crash it before React hydrates (`Buffer is not defined`). Server-only code
// must live in `*.server.ts` files, which TanStack Start's import protection
// keeps out of the client build.
export const CONFIRM_WORD = "DELETE";
