import { createFileRoute } from "@tanstack/react-router";
import { asc } from "drizzle-orm";
import { db } from "#/db/index.server";
import { collections } from "#/db/schema.server";
import { authenticateToken, touchToken } from "#/server/api-tokens.server";

// Lists the collection names for the extension's "save into..." picker. Same
// token auth as `/api/extension/save`; read-only, so a GET is enough.
function json(body: unknown, status = 200): Response {
	return Response.json(body, { status });
}

export const Route = createFileRoute("/api/extension/collections")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const token = await authenticateToken(request);
				if (!token) return json({ error: "Invalid or missing token" }, 401);

				try {
					const rows = await db
						.select({ id: collections.id, name: collections.name })
						.from(collections)
						.orderBy(asc(collections.name));
					await touchToken(token.id);
					return json({ collections: rows });
				} catch (error) {
					console.error("[extension collections failed]", error);
					return json(
						{ error: "Something went wrong. Please try again." },
						500,
					);
				}
			},
		},
	},
});
