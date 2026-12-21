import { createFileRoute } from "@tanstack/react-router";
import { asc } from "drizzle-orm";
import { db } from "#/db/index.server";
import { collections } from "#/db/schema.server";
import { authenticateToken, touchToken } from "#/server/api-tokens.server";
import { createCollectionSchema } from "#/server/collections";
import { insertCollection } from "#/server/collections.server";
import { parseInput, UserError } from "#/server/errors";

// Lists the collection names for the extension's "save into..." picker and
// creates a new collection from the popup. Same token auth as
// `/api/extension/save`; listing is read-only, creating is a POST.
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
					// Same name rules and duplicate check as the in-app dialog.
					const input = parseInput(createCollectionSchema, body);
					const collection = await insertCollection(input.name);
					await touchToken(token.id);
					return json(
						{
							ok: true,
							collection: { id: collection.id, name: collection.name },
						},
						201,
					);
				} catch (error) {
					if (error instanceof UserError) {
						const status =
							error.message === "You already have a collection with that name"
								? 409
								: 400;
						return json({ error: error.message }, status);
					}
					console.error("[extension create collection failed]", error);
					return json(
						{ error: "Something went wrong. Please try again." },
						500,
					);
				}
			},
		},
	},
});
