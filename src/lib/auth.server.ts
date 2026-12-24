// Server-side auth setup (Better Auth). Import this only from server code:
// it reads secrets and talks to the database.
//
// CONCEPT: Better Auth is a library, not a service. It adds its own tables
// (user, session, account, verification) to OUR Postgres through the Drizzle
// adapter, and exposes one request handler (mounted in
// `routes/api/auth/$.tsx`) plus `auth.api.*` functions for server code.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { db } from "#/db/index.server";
import * as schema from "#/db/schema.server";
import { getAccess, isInvited, removeInvite } from "#/server/access.server";

const googleId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
// Without both keys the app runs as before: password sign-in only.
export const googleEnabled = Boolean(googleId && googleSecret);

// Reads BETTER_AUTH_SECRET (signs cookies) and BETTER_AUTH_URL (the app's
// public address) from the environment on its own.
export const auth = betterAuth({
	// Our `db` was created without a schema, so the adapter is told where the
	// tables are. It finds them by the names `user`, `session`, `account` and
	// `verification`; the extra tables in this module are simply ignored.
	database: drizzleAdapter(db, { provider: "pg", schema }),

	emailAndPassword: {
		enabled: true,
		// Passwords are for the owner only: with sign-up off, the public
		// `/api/auth/sign-up/email` endpoint refuses everyone. The owner's account
		// comes from `pnpm create-user`; friends come in through Google.
		disableSignUp: true,
	},

	socialProviders:
		googleId && googleSecret
			? {
					google: {
						clientId: googleId,
						clientSecret: googleSecret,
						// Always show the account chooser, so someone refused with one
						// address can pick another.
						prompt: "select_account",
					},
				}
			: {},

	databaseHooks: {
		user: {
			create: {
				// THE gate on new accounts. `context` is only set for requests that
				// came over HTTP; the operator script has none and passes. Google
				// vouches for the address, so an unverified one is refused too.
				before: async (newUser, context) => {
					if (!context) return;
					if (!newUser.emailVerified || !(await isInvited(newUser.email))) {
						throw new APIError("FORBIDDEN", {
							code: "not_invited",
							message: "This account isn't invited",
						});
					}
				},
				after: async (newUser) => removeInvite(newUser.email),
			},
		},
		session: {
			create: {
				before: async (newSession) => {
					if ((await getAccess(newSession.userId))?.blocked) {
						throw new APIError("FORBIDDEN", {
							code: "blocked",
							message: "This account is blocked",
						});
					}
				},
			},
		},
	},

	// Behind Railway's proxy the visitor's address arrives in a header; without
	// it everyone shares one rate-limit bucket.
	advanced: {
		ipAddress: { ipAddressHeaders: ["x-real-ip", "x-forwarded-for"] },
	},

	// Slows down password guessing. The library only limits in production by
	// default and allows ~3 tries per 10 seconds (thousands a day); this is on
	// everywhere (so what we test is what runs) and allows 5 tries per 5
	// minutes on the two endpoints that take a password. Counters live in memory,
	// which is fine for one server and resets on restart.
	// The limit is per client IP (see `advanced.ipAddress` above).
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
