// Server-side session checks, shared by the page guard and every server function.
import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { auth } from "#/lib/auth.server";
import { getAccess, markSeen } from "./access.server";
import { UserError } from "./errors";

// The signed-in user's session plus what they may do, or null when there is no
// session or the account is blocked. Better Auth reads the session cookie out of
// the request headers and looks the session up in the database.
//
// CONCEPT: `getRequestHeaders()` returns the headers of the request currently
// being handled (the cookie is in there). It only works on the server, which is
// why it lives inside a server function: during SSR the page's own request is
// used, and on a client-side navigation the browser's fetch to this function
// carries the cookie.
async function currentSession() {
	const session = await auth.api.getSession({ headers: getRequestHeaders() });
	if (!session) return null;
	const access = await getAccess(session.user.id);
	if (!access || access.blocked) return null;
	await markSeen(session.user.id);
	return { ...session, user: { ...session.user, ...access } };
}

export const getSession = createServerFn({ method: "GET" }).handler(() =>
	currentSession(),
);

// CONCEPT: server-function middleware. Code that wraps a server function: it
// runs on the server BEFORE the handler, can refuse the call, and can add
// values to `context` for the handler. Attach it with `.middleware([...])`.
// Next.js has no per-action equivalent; you would repeat the check at the top
// of each Server Action (easy to forget), which is exactly what this avoids.
//
// Why this matters: `beforeLoad` on a route protects the PAGE, but every server
// function is also a plain HTTP endpoint anyone can call with curl. Without
// this check, a logged-out visitor could still read, import and delete.
export const authMiddleware = createMiddleware({ type: "function" }).server(
	async ({ next }) => {
		const session = await currentSession();
		if (!session) throw new UserError("Please sign in");
		return next({ context: { user: session.user } });
	},
);

// For the admin page's functions. Middleware can build on middleware.
export const ownerMiddleware = createMiddleware({ type: "function" })
	.middleware([authMiddleware])
	.server(async ({ next, context }) => {
		if (context.user.role !== "owner") throw new UserError("Not allowed");
		return next();
	});
