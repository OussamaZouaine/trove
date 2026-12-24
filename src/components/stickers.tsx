// Trove's own die-cut stickers: the small bit of colour in quiet places (empty
// states, sign-in, covers with no picture). The fills are raw colours on
// purpose: a sticker is artwork and looks the same in both themes.
import type { ReactNode, SVGProps } from "react";
import { folderColor } from "#/lib/folder-colors";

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

// A collection passes its saved `color`; without one, `tone` (its id) picks.
export function FolderSticker({
	color,
	tone = 0,
	...props
}: Omit<StickerProps, "color"> & { color?: string | null; tone?: number }) {
	const { front, back } = folderColor(color, tone);
	return (
		<Sticker {...props}>
			<path
				fill={back}
				d="M7 15a4 4 0 0 1 4-4h13l6 7h23a4 4 0 0 1 4 4v27a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4z"
			/>
			<path
				fill={front}
				stroke="none"
				d="M7 26h50v23a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4z"
			/>
		</Sticker>
	);
}

export function HomeSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path
				fill="#ff6b57"
				d="M8 30L32 9l24 21v23a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z"
			/>
			<path fill="#ffe9b0" stroke="none" d="M26 56V40h12v16z" />
		</Sticker>
	);
}

// A crate with an arrow dropping in: Import, and "Your data".
export function BoxSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path fill="#e59a12" d="M9 28h46v24a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" />
			<path fill="#ffc247" d="M6 20h52v11H6z" />
			<path stroke="#fff" strokeWidth="13" d="M32 7v18m-9-8 9 9 9-9" />
			<path stroke="#0561c4" strokeWidth="6" d="M32 7v18m-9-8 9 9 9-9" />
		</Sticker>
	);
}

export function BalloonSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path stroke="#8b93a1" strokeWidth="3" d="M32 45q-8 7 1 15" />
			<path fill="#ff7eb6" d="M27 50l5-7 5 7z" />
			<ellipse cx="32" cy="25" rx="19" ry="21" fill="#ff7eb6" />
			<circle cx="24" cy="17" r="4" fill="#ffd3e6" stroke="none" />
		</Sticker>
	);
}

export function GearSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			{[0, 45, 90, 135].map((angle) => (
				<rect
					key={angle}
					x="26"
					y="6"
					width="12"
					height="52"
					rx="6"
					fill="#8b93a1"
					stroke="none"
					transform={`rotate(${angle} 32 32)`}
				/>
			))}
			<circle cx="32" cy="32" r="18" fill="#8b93a1" stroke="none" />
			<circle cx="32" cy="32" r="8" fill="#fff" stroke="none" />
		</Sticker>
	);
}

export function FaceSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<circle cx="32" cy="32" r="26" fill="#ffc247" />
			<g stroke="none" fill="#17130f">
				<circle cx="24" cy="27" r="3.5" />
				<circle cx="40" cy="27" r="3.5" />
			</g>
			<path stroke="#17130f" d="M23 39q9 9 18 0" />
		</Sticker>
	);
}

export function PaletteSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path
				fill="#b7a4fb"
				d="M32 7C17 7 7 18 7 32s11 25 24 25c8 0 8-6 6-9-2-4 0-8 6-8h7c5 0 8-4 8-10C58 17 47 7 32 7z"
			/>
			<g stroke="none">
				<circle cx="20" cy="29" r="5" fill="#ff6b57" />
				<circle cx="31" cy="19" r="5" fill="#ffc247" />
				<circle cx="44" cy="24" r="5" fill="#2fc48d" />
			</g>
		</Sticker>
	);
}

export function KeySticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path stroke="#fff" strokeWidth="15" d="M32 33l22 21m-8-8-7 7" />
			<path stroke="#e59a12" strokeWidth="8" d="M32 33l22 21m-8-8-7 7" />
			<circle cx="23" cy="23" r="17" fill="#ffc247" />
			<circle cx="19" cy="19" r="5" fill="#fff" stroke="none" />
		</Sticker>
	);
}

export function PuzzleSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path
				fill="#2fc48d"
				d="M9 18h14c-3-13 18-13 15 0h16v14c-12-3-12 18 0 15v10H9V43c13 3 13-18 0-15z"
			/>
		</Sticker>
	);
}

export function SparkSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path fill="#ffc247" d="M26 10l7 18 18 7-18 7-7 18-7-18-13-7 13-7z" />
			<path fill="#4f9dff" d="M50 6l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
		</Sticker>
	);
}

export function DoorSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path fill="#ff6b57" d="M15 7h34v50H15z" />
			<circle cx="40" cy="33" r="4" fill="#fff" stroke="none" />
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

export function NewsSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path fill="#ffb443" d="M9 12h38v38a6 6 0 0 1-6 6H15a6 6 0 0 1-6-6z" />
			<path fill="#ff6b57" d="M47 24h8v26a6 6 0 0 1-12 0z" />
			<path fill="none" strokeWidth="5" d="M17 24h22M17 34h22M17 44h12" />
		</Sticker>
	);
}

export function BellSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path
				fill="#ffb443"
				d="M32 8c-11 0-17 8-17 19v11l-6 10h46l-6-10V27c0-11-6-19-17-19z"
			/>
			<path fill="#ff6b57" d="M25 51h14a7 7 0 0 1-14 0z" />
		</Sticker>
	);
}

export function ClockSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<circle fill="#10b981" cx="32" cy="33" r="24" />
			<path fill="none" strokeWidth="5" d="M32 21v13l9 6" />
		</Sticker>
	);
}

export function TrashSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path fill="#ff6b6b" d="M14 20h36l-3 33a5 5 0 01-5 4H22a5 5 0 01-5-4z" />
			<path fill="#ff8f8f" d="M10 12h13l3-5h12l3 5h13v9H10z" />
			<path fill="none" strokeWidth="4" d="M26 30v17M38 30v17" />
		</Sticker>
	);
}
