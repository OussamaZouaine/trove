import { createFileRoute } from "@tanstack/react-router";
import { auth } from "#/lib/auth.server";

// CONCEPT: server route. A route file with a `server.handlers` block is a plain
// HTTP endpoint (no component): here it answers GET and POST to `/api/auth/...`.
// The `$` at the end of the file name is a splat (catch-all), so ONE file serves
// every auth URL (`/api/auth/sign-in/email`, `/api/auth/sign-out`,
// `/api/auth/get-session`...) and Better Auth does its own routing inside.
// Next.js equivalent: `app/api/auth/[...all]/route.ts`.
export const Route = createFileRoute("/api/auth/$")({
	server: {
		handlers: {
			GET: ({ request }) => auth.handler(request),
			POST: ({ request }) => auth.handler(request),
		},
	},
});
