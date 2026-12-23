import { createFileRoute } from "@tanstack/react-router";
import { getExtensionRelease } from "#/server/extension-release.server";

// Firefox's update manifest. The signed extension names this address in
// `update_url` (extension/wxt.config.ts), so installed copies update themselves.
export const Route = createFileRoute("/extension/updates.json")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const { version } = await getExtensionRelease();
				// Behind Railway's proxy the request looks like plain http, and
				// Firefox only follows https update links.
				const origin = process.env.BETTER_AUTH_URL ?? request.url;
				const update_link = new URL("/extension/firefox.xpi", origin).href;
				return Response.json({
					addons: {
						"trove@personal": { updates: [{ version, update_link }] },
					},
				});
			},
		},
	},
});
