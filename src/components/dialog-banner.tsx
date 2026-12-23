import type { CSSProperties, ReactNode } from "react";
import { SparkSticker } from "#/components/stickers";

// The tinted top of a playful dialog: one big sticker between two sparks.
export function DialogBanner({
	children,
	className = "",
	style,
}: {
	children: ReactNode;
	// The tint.
	className?: string;
	style?: CSSProperties;
}) {
	return (
		<div
			className={`relative flex h-32 items-center justify-center transition-colors ${className}`}
			style={style}
		>
			<SparkSticker className="absolute top-5 left-8 size-9 -rotate-12" />
			<SparkSticker className="absolute right-12 bottom-4 size-6 rotate-12" />
			{children}
		</div>
	);
}

// Shared by the dialogs that open with a banner.
export const bannerDialogClass =
	"gap-0 overflow-hidden rounded-[28px] p-0 sm:max-w-sm";
export const dialogTitleClass =
	"font-display text-2xl font-black tracking-tight";
