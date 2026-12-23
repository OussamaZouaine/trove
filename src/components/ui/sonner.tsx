import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { BalloonSticker, SparkSticker } from "#/components/stickers";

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
			// The same die-cut stickers and pill buttons as the dialogs.
			icons={{
				success: <SparkSticker className="size-8 -rotate-12" />,
				error: <BalloonSticker className="size-8 -rotate-6" />,
			}}
			toastOptions={{
				classNames: {
					toast: "!gap-3 !rounded-[22px] !border-2 !p-4 !shadow-xl",
					icon: "!m-0 !size-8",
					title: "!font-display !text-base !font-black !tracking-tight",
					// Sonner's own description grey is unreadable on a dark background.
					description: "!text-muted-foreground",
					actionButton:
						"!h-9 !rounded-full !bg-foreground !px-4 !text-sm !font-bold !text-background",
				},
			}}
			{...props}
		/>
	);
}

export { Toaster };
