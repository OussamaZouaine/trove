import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { MAX_STASH_TABS } from "#/lib/stash";
import { authenticateToken, touchToken } from "#/server/api-tokens.server";
import { parseInput, UserError } from "#/server/errors";
import { RateLimitError } from "#/server/rate-limit.server";
import { planStash } from "#/server/stash.server";

// Looks over the tabs the extension is about to stash and suggests a
// collection for each. Saves nothing. Same token auth as `/api/extension/save`.
function json(body: unknown, status = 200): Response {
	return Response.json(body, { status });
}

const planSchema = z.object({
	tabs: z
		.array(z.object({ url: z.string().max(8192), title: z.string() }))
		.min(1)
		.max(MAX_STASH_TABS, "Too many tabs at once"),
});

export const Route = createFileRoute("/api/extension/stash")({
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
					const { tabs } = parseInput(planSchema, body);
					const plan = await planStash(token.userId, tabs);
					await touchToken(token.id);
					return json(plan);
				} catch (error) {
					if (error instanceof RateLimitError) {
						return json({ error: error.message }, 429);
					}
					if (error instanceof UserError) {
						return json({ error: error.message }, 400);
					}
					console.error("[extension stash failed]", error);
					return json(
						{ error: "Something went wrong. Please try again." },
						500,
					);
				}
			},
		},
	},
});
