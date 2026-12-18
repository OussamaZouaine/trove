// Server-side auth setup (Better Auth). Import this only from server code:
// it reads secrets and talks to the database.
//
// CONCEPT: Better Auth is a library, not a service. It adds its own tables
// (user, session, account, verification) to OUR Postgres through the Drizzle
// adapter, and exposes one request handler (mounted in
// `routes/api/auth/$.tsx`) plus `auth.api.*` functions for server code.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { db } from "#/db/index.server";
import * as schema from "#/db/schema.server";

// Reads BETTER_AUTH_SECRET (signs cookies) and BETTER_AUTH_URL (the app's
// public address) from the environment on its own.
export const auth = betterAuth({
	// Our `db` was created without a schema, so the adapter is told where the
	// tables are. It finds them by the names `user`, `session`, `account` and
	// `verification`; the extra tables in this module are simply ignored.
	database: drizzleAdapter(db, { provider: "pg", schema }),

	emailAndPassword: {
		enabled: true,
		// Trove has exactly one user. With sign-up off, the public
		// `/api/auth/sign-up/email` endpoint refuses everyone, so nobody can
		// create a second account on a deployed copy. The one account is created
		// by a script (see PLAN.md, Phase 6, step 4).
		disableSignUp: true,
	},

	// Slows down password guessing. The library only limits in production by
	// default and allows ~3 tries per 10 seconds (thousands a day); this is on
	// everywhere (so what we test is what runs) and allows 5 tries per 5
	// minutes on the two endpoints that take a password. Counters live in memory,
	// which is fine for one server and resets on restart.
	// Deploy note: the limit is per client IP, and behind a reverse proxy the IP
	// must come from a trusted header (see `advanced.ipAddress.trustedProxies` in
	// the Better Auth docs), otherwise every visitor looks like the proxy.
	rateLimit: {
		enabled: true,
		customRules: {
			"/sign-in/email": { window: 300, max: 5 },
			"/change-password": { window: 300, max: 5 },
		},
	},

	plugins: [
		// CONCEPT: TanStack Start sets response headers through its own request
		// context, which Better Auth can't see by itself. This plugin copies the
		// session cookie Better Auth wants to set onto the real response, so
		// signing in from a server function works. The docs require it to be the
		// LAST plugin in the list.
		tanstackStartCookies(),
	],
});
