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
			"https://trove.up.railway.app/*",
			"http://localhost:3000/*",
		],
		// Firefox needs a stable add-on id to sign the extension. 140+ is the
		// first version with Firefox's built-in data-collection consent prompt,
		// which AMO now requires new extensions to use instead of a custom one.
		// AMO also requires declaring what leaves the browser: the current page
		// URL when saving and the Trove token that authenticates the request.
		...(browser === "firefox"
			? {
					browser_specific_settings: {
						gecko: {
							id: "trove@personal",
							strict_min_version: "140.0",
							data_collection_permissions: {
								required: ["browsingActivity", "authenticationInfo"],
							},
						},
					},
				}
			: {}),
	}),
});
