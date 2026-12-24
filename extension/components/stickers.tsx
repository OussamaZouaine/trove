// Copies of the app's die-cut stickers (src/components/stickers.tsx): the
// extension is built on its own and cannot import app code. Raw colours on
// purpose, a sticker looks the same in both themes.
import type { ReactNode } from "react";

type StickerProps = { className?: string };

function Sticker({
	children,
	className,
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
			paintOrder="stroke"
			className={className}
			style={{ filter: "drop-shadow(0 2px 3px rgb(0 0 0 / 0.18))" }}
		>
			{children}
		</svg>
	);
}

// Copy of the app's `src/lib/folder-colors.ts`.
const FOLDER_COLORS = [
	{ id: "butter", front: "#ffc247", back: "#e59a12" },
	{ id: "lilac", front: "#b7a4fb", back: "#8b73e0" },
	{ id: "mint", front: "#2fc48d", back: "#1f9a6d" },
	{ id: "coral", front: "#ff8a7a", back: "#e0604f" },
	{ id: "blue", front: "#4f9dff", back: "#2b74d1" },
	{ id: "pink", front: "#ff7eb6", back: "#d9588f" },
];

export const folderFront = (color?: string | null, tone = 0) =>
	(FOLDER_COLORS.find((c) => c.id === color) ?? FOLDER_COLORS[tone % 5]!).front;

// A collection passes its saved `color`; without one, `tone` (its id) picks.
export function FolderSticker({
	color,
	tone = 0,
	className,
}: Omit<StickerProps, "color"> & { color?: string | null; tone?: number }) {
	const { front, back } =
		FOLDER_COLORS.find((c) => c.id === color) ?? FOLDER_COLORS[tone % 5]!;
	return (
		<Sticker className={className}>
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

export function GemSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path fill="#4f9dff" d="M18 11h28l12 16-26 28L6 27z" />
			<path fill="#a9d0ff" stroke="none" d="M22 15h20l8 11H14z" />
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

export function SparkSticker(props: StickerProps) {
	return (
		<Sticker {...props}>
			<path fill="#ffc247" d="M26 10l7 18 18 7-18 7-7 18-7-18-13-7 13-7z" />
			<path fill="#4f9dff" d="M50 6l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
		</Sticker>
	);
}
