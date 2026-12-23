import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

// Written by hand: the ui-sdk-rhea registry has no `sonner` item. Colors come
// from our tokens, so toasts follow the `.dark` class without a theme prop.
function Toaster(props: ToasterProps) {
	return (
		<Sonner
			className="toaster group"
			style={
				{
					"--normal-bg": "var(--popover)",
					"--normal-text": "var(--popover-foreground)",
					"--normal-border": "var(--border)",
					"--border-radius": "var(--radius)",
				} as CSSProperties
			}
			toastOptions={{
				// Sonner's own description grey is unreadable on a dark background.
				classNames: { description: "!text-muted-foreground" },
			}}
			{...props}
		/>
	);
}

export { Toaster };
