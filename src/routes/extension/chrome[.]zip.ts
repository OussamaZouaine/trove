import { createFileRoute } from "@tanstack/react-router";
import { sendReleaseFile } from "#/server/extension-release.server";

// `/extension/chrome.zip`: the latest release file (`[.]` in a file name is a
// literal dot). Public on purpose: Firefox fetches updates without a session,
// and the same files are public on GitHub.
export const Route = createFileRoute("/extension/chrome.zip")({
	server: {
		handlers: {
			GET: ({ request }) => sendReleaseFile("chrome", request),
		},
	},
});
