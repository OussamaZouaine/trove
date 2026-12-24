import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

// WXT builds the extension from `entrypoints/`. The manifest is generated from
// this config plus the entrypoints (popup.html becomes the toolbar popup,
// options/index.html becomes the options page), so there is no hand-written
// manifest.json to keep in sync.
//
// `manifest` is a function of the target browser, which is how the Firefox-only
// `browser_specific_settings` block stays out of the Chrome manifest.
export default defineConfig({
	// `@wxt-dev/module-react` wires `@vitejs/plugin-react` into WXT's Vite build
	// (JSX/TSX entrypoints, fast refresh in dev). Tailwind v4 runs as a Vite
	// plugin and reads the `@import "tailwindcss"` in assets/styles.css.
	modules: ["@wxt-dev/module-react"],
	vite: () => ({
		plugins: [tailwindcss()],
	}),
	manifestVersion: 3,
	manifest: ({ browser }) => ({
		name: "Trove",
		description: "Save the page you are on to Trove, with its preview.",
		// `contextMenus` adds the right-click item and shows no install warning.
		permissions: ["storage", "activeTab", "contextMenus"],
		// Asked for the first time "Stash tabs" is used, not at install: it reads
		// every tab's address and title.
		optional_permissions: ["tabs"],
		// Opens the popup from the keyboard; Enter then saves.
		commands: {
			_execute_action: { suggested_key: { default: "Alt+Shift+K" } },
		},
		// The extension may fetch only these origins. Point it at another server
		// and that origin has to be added here too.
		host_permissions: [
			"https://trove.up.railway.app/*",
			"http://localhost:3000/*",
		],
		// Firefox needs a stable add-on id to sign the extension. 142+ is the
		// first version where Firefox for Android supports the built-in
		// data-collection consent prompt (`data_collection_permissions`), which
		// AMO now requires new extensions to use instead of a custom one (desktop
		// had it in 140). AMO also requires declaring what leaves the browser:
		// the current page URL when saving and the Trove token that authenticates
		// the request.
		...(browser === "firefox"
			? {
					browser_specific_settings: {
						gecko: {
							id: "trove@personal",
							strict_min_version: "142.0",
							// Signed copies check this and update themselves. Allowed
							// for unlisted add-ons only, and fixed once signed.
							update_url: "https://trove.up.railway.app/extension/updates.json",
							data_collection_permissions: {
								required: ["browsingActivity", "authenticationInfo"],
							},
						},
					},
				}
			: {}),
	}),
});
