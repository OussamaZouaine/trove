import { createAuthClient } from "better-auth/react";

// The browser's side of Better Auth: small helpers (`signIn.email`, `signOut`)
// that call the `/api/auth/*` endpoint. With no `baseURL` it uses the page's own
// origin, so it works unchanged in development and on a deployed copy.
export const authClient = createAuthClient();
