import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

const config = defineConfig({
	resolve: { tsconfigPaths: true },
	plugins: [
		devtools(),
		nitro({
			rollupConfig: { external: [/^@sentry\//] },
			// Sent with every response. The frame headers stop another site from
			// showing Trove inside a hidden frame to steal clicks. Set here, not as
			// request middleware in `src/start.ts`, which would replace Start's
			// built-in CSRF check.
			routeRules: {
				"/**": {
					headers: {
						"content-security-policy": "frame-ancestors 'none'",
						"x-frame-options": "DENY",
						"x-content-type-options": "nosniff",
						"referrer-policy": "strict-origin-when-cross-origin",
						"strict-transport-security": "max-age=31536000",
					},
				},
			},
		}),
		tailwindcss(),
		tanstackStart(),
		viteReact(),
		babel({ presets: [reactCompilerPreset()] }),
	],
});

export default config;
