// Trove's own die-cut stickers: the small bit of colour in quiet places (empty
// states, sign-in, covers with no picture). The fills are raw colours on
// purpose: a sticker is artwork and looks the same in both themes.
import type { ReactNode, SVGProps } from "react";

type StickerProps = SVGProps<SVGSVGElement>;

function Sticker({
	children,
	...props
}: StickerProps & { children: ReactNode }) {
	return (
		<svg
			viewBox="0 0 64 64"
			fill="none"
			aria-hidden="true"
			stroke="#fff"
			strokeWidth="4"
			strokeLinejoin="round"
			strokeLinecap="round"
			// The white edge is drawn under the fill, like the margin of a sticker.
			paintOrder="stroke"
			style={{ filter: "drop-shadow(0 2px 3px rgb(0 0 0 / 0.18))" }}
			{...props}
		>
			{children}
		</svg>
	);
}

export function BookmarkSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path
				fill="#ffb443"
				d="M9 17h24v38L21 46 9 55z"
				transform="rotate(-12 21 36)"
			/>
			<path
				fill="#ff6b6b"
				d="M31 15h24v38L43 44l-12 9z"
				transform="rotate(11 43 34)"
			/>
			<path fill="#4f9dff" d="M20 9h24v45L32 45l-12 9z" />
		</Sticker>
	);
}

export function SearchSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path stroke="#fff" strokeWidth="15" d="M39 39l15 15" />
			<path stroke="#7b61d9" strokeWidth="8" d="M39 39l15 15" />
			<circle cx="27" cy="27" r="19" fill="#4f9dff" />
			<circle cx="27" cy="27" r="11" fill="#d9ecff" stroke="none" />
		</Sticker>
	);
}

export function FolderSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path
				fill="#e59a12"
				d="M7 15a4 4 0 0 1 4-4h13l6 7h23a4 4 0 0 1 4 4v27a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4z"
			/>
			<path
				fill="#ffc247"
				stroke="none"
				d="M7 26h50v23a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4z"
			/>
		</Sticker>
	);
}

export function StarSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path
				fill="#2fc48d"
				d="M32 7l7 15.500 17 1.800-12.700 11.500 3.600 16.700L32 44l-14.900 8.500 3.600-16.700L8 24.300l17-1.800z"
			/>
		</Sticker>
	);
}

const covers = [
	{ Art: BookmarkSticker, tint: "bg-brand-soft" },
	{ Art: StarSticker, tint: "bg-mint-soft" },
	{ Art: FolderSticker, tint: "bg-butter-soft" },
	{ Art: SearchSticker, tint: "bg-danger-soft" },
];

// The same seed (a site name) always gets the same colour and sticker, so a
// card without a picture still looks like itself on every visit.
function coverFor(seed: string) {
	let hash = 0;
	for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return covers[hash % covers.length];
}

export function coverTint(seed: string) {
	return coverFor(seed).tint;
}

// Stands in for a preview image that is missing or failed to load.
export function StickerCover({
	seed,
	className = "",
}: {
	seed: string;
	className?: string;
}) {
	const { Art, tint } = coverFor(seed);
	return (
		<div className={`flex items-center justify-center ${tint} ${className}`}>
			<Art className="size-16 -rotate-6" />
		</div>
	);
}

export function GemSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path fill="#4f9dff" d="M18 11h28l12 16-26 28L6 27z" />
			<path fill="#a9d0ff" stroke="none" d="M22 15h20l8 11H14z" />
		</Sticker>
	);
}
