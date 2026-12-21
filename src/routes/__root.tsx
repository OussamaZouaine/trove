import { TanStackDevtools } from "@tanstack/react-devtools";
import type { QueryClient } from "@tanstack/react-query";
import {
	createRootRouteWithContext,
	HeadContent,
	Scripts,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { useEffect } from "react";
import { themeInitScript, watchSystemTheme } from "#/lib/theme";
import TanStackQueryDevtools from "../integrations/tanstack-query/devtools";
import appCss from "../styles.css?url";

interface MyRouterContext {
	queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
	head: () => ({
		meta: [
			{
				charSet: "utf-8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{
				title: "Trove",
			},
		],
		links: [
			{
				rel: "icon",
				href: "/trove-mark.svg",
				type: "image/svg+xml",
			},
			{
				rel: "stylesheet",
				href: appCss,
			},
		],
		// Runs before first paint so a dark-mode device never flashes white.
		scripts: [{ children: themeInitScript }],
	}),
	shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
	// Follow the operating system's light/dark switch while "System" is chosen.
	useEffect(() => watchSystemTheme(), []);

	return (
		// `suppressHydrationWarning`: the init script adds a `dark` class to this
		// element before React loads, so the server's HTML and the browser's differ
		// on purpose. This tells React not to warn about that one element.
		<html lang="en" suppressHydrationWarning>
			<head>
				<HeadContent />
			</head>
			<body>
				{children}
				<TanStackDevtools
					config={{
						position: "bottom-right",
					}}
					plugins={[
						{
							name: "Tanstack Router",
							render: <TanStackRouterDevtoolsPanel />,
						},
						TanStackQueryDevtools,
					]}
				/>
				<Scripts />
			</body>
		</html>
	);
}
