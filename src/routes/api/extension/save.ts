import { createFileRoute } from "@tanstack/react-router";
import { authenticateToken, touchToken } from "#/server/api-tokens.server";
import { addBookmarkSchema } from "#/server/bookmarks";
import { saveBookmark } from "#/server/bookmarks.server";
import { parseInput, UserError } from "#/server/errors";
import { RateLimitError } from "#/server/rate-limit.server";

// CONCEPT: server route, not a server function. A route with `server.handlers`
// answers plain HTTP (`POST /api/extension/save`), which is what a browser
// extension needs: no cookie, no CSRF origin check, and real HTTP status codes.
// A `createServerFn` would also work, but it assumes a same-origin browser
// session and reports errors in a 200 body.
//
// Auth here is the personal access token created in Settings, sent as
// `Authorization: Bearer trove_...`. The session cookie is not involved.
function json(body: unknown, status = 200): Response {
	return Response.json(body, { status });
}

export const Route = createFileRoute("/api/extension/save")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const token = await authenticateToken(request);
				if (!token) return json({ error: "Invalid or missing token" }, 401);

				let body: unknown;
				try {
					body = await request.json();
				} catch {
					return json({ error: "Expected a JSON body" }, 400);
				}

				try {
					// Same validation and insert as the in-app "New bookmark" form,
					// so duplicates, URL cleaning, SSRF checks and previews match.
					const input = parseInput(addBookmarkSchema, body);
					const bookmark = await saveBookmark(
						token.userId,
						input.url,
						input.collectionId,
						{ stash: (body as { stash?: unknown } | null)?.stash === true },
					);
					await touchToken(token.id);
					return json({
						ok: true,
						bookmark: {
							id: bookmark.id,
							url: bookmark.url,
							title: bookmark.title,
							kind: bookmark.kind,
						},
					});
				} catch (error) {
					if (error instanceof RateLimitError) {
						return json({ error: error.message }, 429);
					}
					if (error instanceof UserError) {
						// A duplicate is the common, expected answer: 409 lets the
						// extension say "already saved" instead of "failed".
						const status =
							error.message === "You already saved this link" ? 409 : 400;
						return json({ error: error.message }, status);
					}
					// Unexpected errors may contain internals; log them, answer plainly.
					console.error("[extension save failed]", error);
					return json(
						{ error: "Something went wrong. Please try again." },
						500,
					);
				}
			},
		},
	},
});
