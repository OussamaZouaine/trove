# Per-user AI provider keys

Status: shelved (2026-12-23). Friends will use the owner's key, switched on per
user; see `MULTI_USER_PLAN.md`.
Last updated: 2026-12-23.

## Goal

Let each signed-in user bring their own AI provider API key (Gemini first) and
manage it in **Settings → Smart summaries**, instead of relying on one
server-wide `GEMINI_API_KEY`. Keys belong to the user's account so the
multi-user plan can give every person their own quota and billing without the
owner paying for or sharing a key.

Chosen security model: **encrypted at rest, decrypted by the server only when
calling the provider**. Each user's key is stored per-user, encrypted with
AES-256-GCM under a server-held master secret. The UI only ever sees a masked
hint (last 4 characters); server functions never return the plaintext or the
ciphertext.

## Threat model (be explicit)

- A leaked database dump alone does not reveal usable keys: rows hold only
  ciphertext, IV, auth tag and the last 4 characters.
- One user cannot read, use or overwrite another user's key: every query is
  scoped by the session `user.id`, and the ciphertext is bound to the owner
  and provider (AAD), so copying a row to another user fails decryption.
- Keys are never logged, never put in URLs, never selected into loader data,
  and never returned by a server function after saving. The Settings input is
  `type="password"`, `autocomplete="off"`.
- **Limit of this model:** the server must decrypt a key to call Gemini, and
  the server holds the master secret in its environment. As the operator you
  can technically decrypt stored keys. This is acceptable for friends bringing
  their own keys; true zero-access would require passphrase-based browser
  decryption, which breaks server-side page fetching, YouTube video input and
  the `pnpm enrich` CLI.
- The server-wide `GEMINI_API_KEY` stays as a fallback (useful for the CLI and
  for the owner before a key is saved in Settings). A user's saved key takes
  priority over the env fallback.

## Schema

File: `src/db/schema.server.ts` (new table declared after the Better Auth
tables, because it references `user.id`).

- Add `aiKeys` → table `ai_keys`:
  - `id serial primary key`
  - `userId text not null references user.id on delete cascade`
  - `provider text not null default 'gemini'` (plain text + `$type` union, same
    pattern as `bookmarks.kind`; adding OpenAI/Anthropic later needs no
    migration)
  - `encryptedKey text not null` (versioned string: `v1.<iv>.<tag>.<ciphertext>`,
    base64url parts)
  - `keyHint text not null` (last 4 characters only)
  - `createdAt timestamp default now not null`
  - `updatedAt timestamp default now, on update now, not null`
  - unique constraint on `(userId, provider)` so each user has one key per
    provider and upserts have a conflict target.
- No change to existing tables. Existing bookmarks/collections still belong to
  the single account until the multi-user migration lands.

## Encryption helper

File: `src/server/ai-keys.server.ts` (server-only, uses `node:crypto` and the
database).

- Master key derivation: use `AI_KEYS_SECRET` when set, otherwise derive a
  dedicated 32-byte key from `BETTER_AUTH_SECRET` with HKDF-SHA256 (fixed salt
  and info string, e.g. `trove-ai-keys` / `trove-ai-keys-v1`). This works
  without adding a required env var locally or on Railway, while still allowing
  a dedicated secret later.
- Rotating `AI_KEYS_SECRET` or `BETTER_AUTH_SECRET` invalidates saved keys
  (they fail to decrypt and the user must paste them again); note this in
  `.env.example` and deployment docs.
- `encryptApiKey(plaintext, userId, provider)`:
  - random 12-byte IV per save, AES-256-GCM, auth tag stored in the string.
  - AAD = `${userId}:${provider}`, binding the ciphertext to its owner/provider.
  - return `v1.<iv>.<tag>.<ciphertext>` using base64url.
- `decryptApiKey(stored, userId, provider)`: parse, verify version, set AAD and
  tag, decrypt; throw on tamper/mismatch.
- `getUserApiKey(userId, provider)`: select the encrypted row, decrypt; return
  `null` when no row exists. On decrypt failure, log a safe message (no
  ciphertext/key) and throw `UserError` asking the user to save the key again.
- `hasUserApiKey(userId, provider)`: cheap existence check for status/configured
  flags (no decryption).
- `getUserApiKeyMeta(userId, provider)`: select only `keyHint` and `updatedAt`.
- `saveUserApiKey(userId, provider, plaintext)`: encrypt, upsert on
  `(userId, provider)`, update `encryptedKey`, `keyHint`, `updatedAt`; return
  hint and timestamp.
- `deleteUserApiKey(userId, provider)`: delete the caller's row.
- `isGeminiEnvConfigured()`: whether `process.env.GEMINI_API_KEY` is non-empty
  (stays in `enrich.server.ts` or shared from here).

## Server functions

File: `src/server/ai-keys.ts` (all gated by `authMiddleware`, wrapped in
`guard`, inputs validated with `parseInput`; `userId` comes only from
`context.user.id`).

- `getAiKeyStatus` (GET): returns
  `{ hasKey, hint, updatedAt, envConfigured }` for provider `gemini`. Never
  selects `encryptedKey` or plaintext.
- `saveAiKey` (POST): input `{ provider: "gemini" (default), key: string }`.
  - Trim; validate length and charset (`^[A-Za-z0-9_-]{20,300}$`, friendly
    error "Paste a valid Gemini API key"). Do not log the value.
  - Encrypt and upsert for the session user; return `{ hasKey: true, hint,
    updatedAt }`.
- `deleteAiKey` (POST): input `{ provider: "gemini" (default) }`; delete the
  session user's row; return `{ hasKey: false }`.
- Provider validation is an enum with only `gemini` for now so the API shape is
  ready for more providers without accepting unknown strings.

## Enrichment changes

Files: `src/server/enrich.server.ts`, `src/server/enrich.ts`,
`scripts/enrich.ts`.

- `enrich.server.ts`:
  - Replace the sync env-only `isGeminiConfigured()` with:
    - `isGeminiConfigured(userId?: string): Promise<boolean>` — true when the
      user has a stored key or the env fallback is set.
    - `resolveGeminiKey(userId?: string): Promise<string | null>` — stored key
      for that user first, then `process.env.GEMINI_API_KEY`.
  - `enrichOne(bookmark, apiKey: string)`: take the resolved key as a
    parameter instead of reading env; keep the `missing_key` guard for safety.
  - Add `invalid_key` to `EnrichOutcome.reason`: when Gemini answers 400/401/403
    with an API-key error body, return `invalid_key` instead of a generic
    failure. This lets the UI tell the user to update their key rather than
    blaming the bookmark.
  - `enrichBatch(options)`: resolve the env key once (`resolveGeminiKey()` with
    no user id) and pass it to each `enrichOne`; add `invalidKey` to
    `EnrichBatchResult` and stop the batch (leaving rows pending) when the key
    is invalid.
  - Update stale comments that still mention the removed Settings batch button.
- `enrich.ts`:
  - `enrichBookmark`: resolve the key for `context.user.id`; if missing, throw
    `UserError("Add your Gemini API key in Settings → Smart summaries to
    summarize bookmarks")`; if outcome is `invalid_key`, throw
    `UserError("Gemini rejected your API key. Update it in Settings → Smart
    summaries.")`; other failures keep the current generic message.
  - `getEnrichStats`: take `context.user.id`; `configured` becomes
    `await isGeminiConfigured(context.user.id)` so Settings reflects the user's
    key or env fallback.
- `scripts/enrich.ts` (`pnpm enrich`): unchanged behavior, still uses the
  server-wide `GEMINI_API_KEY`; update the missing-key message to mention
  missing/invalid key. Per-user CLI backfill is deferred to the multi-user plan
  (optional `--user` filter).

## Settings UI

File: `src/routes/_app/settings.tsx`.

- Route loader: load `getAiKeyStatus()` alongside `listApiTokens()` and
  `getEnrichStats()`; return `{ tokens, enrich, aiKey }`.
- `EnrichPanel` becomes the key manager plus the existing read-only counts:
  - Counts line stays (`pending · done · failed`).
  - When `!configured`: message that smart summaries are off until a key is
    added below (or `GEMINI_API_KEY` is set on the server).
  - Key card:
    - Heading "Gemini API key", short note that it is stored encrypted for the
      user's account and used for summaries/tags.
    - If `aiKey.hasKey`: show "Saved key ending in {hint}" and "Updated
      {formatDay(updatedAt)}" plus a **Remove key** button (busy state, calls
      `deleteAiKey`, then `router.invalidate()`).
    - If no user key and `aiKey.envConfigured`: note that a server-wide
      `GEMINI_API_KEY` is set and adding a personal key overrides it.
    - Form: `Label` + `Input` (`type="password"`, `autoComplete="off"`,
      `spellCheck={false}`, monospace, placeholder `AIza...`) and submit
      **Save key** / **Replace key** (`saveAiKey`, clears the input on success,
      `router.invalidate()`).
    - Status/error lines: `Saved.` style success in `text-mint`, errors as
      `role="alert"` `text-destructive`; validation errors from the server are
      shown as-is.
    - Hint text: use the sparkles button on a bookmark card/row to summarize
      it; for large batches run `pnpm enrich` in a terminal (with a server-wide
      `GEMINI_API_KEY`). Link to Google AI Studio for a free key.
- Keep styling on existing tokens/utilities (`bg-brand-soft`, `rounded-xl`,
  `text-muted-foreground`, `Button`, `Input`, `Label`); no raw colors.

## Environment and deployment

- `.env.example`: document optional `AI_KEYS_SECRET` (dedicated master secret;
  if empty, derived from `BETTER_AUTH_SECRET`; changing either invalidates
  saved keys) and update the `GEMINI_API_KEY` comment to say it is now a
  server-wide fallback/CLI key.
- Railway: no new required variable; `BETTER_AUTH_SECRET` already exists.
  Optionally add `AI_KEYS_SECRET` later.
- Schema deploy: run `pnpm drizzle-kit push` **before** deploying the app code
  (additive new table, no existing data touched). This is safe to run against
  production while the old deployment serves; the old code ignores `ai_keys`.
- Existing `GEMINI_API_KEY` on Railway keeps working as fallback until the
  owner saves a personal key in Settings.

## Interaction with the multi-user plan

- `ai_keys.user_id` already has the final shape, so no second migration is
  needed for keys when `MULTI_USER_PLAN.md` lands.
- The multi-user work still needs to add `userId` to bookmarks, collections and
  API tokens; until then `enrichBookmark` checks the caller's key but bookmark
  rows remain global (existing known gap).
- When multi-user lands, `scripts/enrich.ts` should accept a user filter or stay
  documented as an operator tool using the server-wide env key.
- Extension tokens must never expose AI keys; extension endpoints do not read
  `ai_keys`.

## Tests and QA checklist

- Crypto unit checks (Node `node:test` or a small `tsx` script): encrypt/decrypt
  roundtrip; wrong `userId` or provider fails; tampered ciphertext/tag fails;
  output string does not contain the plaintext.
- Server: save a key for user A, status returns only hint/updatedAt; A's key is
  used by `enrichBookmark` even when env fallback exists; B (future test) cannot
  read/overwrite A's key; removing A's key falls back to env if set.
- Settings UI in Chrome: save, replace, remove; masked hint and updated date;
  validation error for short/garbage key; password input cleared after save;
  network response/loader data contains no plaintext or ciphertext; summarize
  button on a card uses the saved key; invalid key shows the "rejected" message;
  no key + no env shows the add-key prompt.
- CLI: `pnpm enrich` still works with `GEMINI_API_KEY` only and reports
  missing/invalid key clearly.
- `pnpm exec tsc --noEmit`, `pnpm build`, `pnpm check` (note pre-existing CRLF
  noise), `git diff --check`.

## Out of scope for this change

- Providers other than Gemini (schema and UI copy are ready; add per-provider
  calls and validation later).
- Testing/validating the key against Gemini at save time (a wrong key surfaces
  on first summarize with a clear message).
- Passphrase-locked client-side encryption / zero-knowledge storage.
- Per-user model choice, key rotation UI, usage quotas or billing.
- Encrypting the server-wide env fallback (it stays a deployment secret).
