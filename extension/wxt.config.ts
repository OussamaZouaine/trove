import { defineConfig } from "wxt";

// WXT builds the extension from `entrypoints/`. The manifest is generated from
// this config plus the entrypoints (popup.html becomes the toolbar popup,
// options/index.html becomes the options page), so there is no hand-written
// manifest.json to keep in sync.
//
// `manifest` is a function of the target browser, which is how the Firefox-only
// `browser_specific_settings` block stays out of the Chrome manifest.
export default defineConfig({
	manifestVersion: 3,
	manifest: ({ browser }) => ({
		name: "Trove",
		description: "Save the page you are on to Trove, with its preview.",
		permissions: ["storage", "activeTab"],
		// The extension may fetch only these origins. Point it at another server
		// and that origin has to be added here too.
		host_permissions: [
			"https://trove-production-405a3545.up.railway.app/*",
			"http://localhost:3000/*",
		],
		// Firefox needs a stable add-on id to sign the extension, and declares the
		// oldest version it supports (MV3 with no background script: 115 is safe).
		...(browser === "firefox"
			? {
					browser_specific_settings: {
						gecko: { id: "trove@personal", strict_min_version: "115.0" },
					},
				}
			: {}),
	}),
});
