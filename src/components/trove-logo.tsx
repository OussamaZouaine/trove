import { useId } from "react";

// Trove's brand mark: a bookmark ribbon whose crown is cut like a faceted gem
// (a "saved treasure"). The facet lines are a mask rather than colored strokes,
// so the tile gradient shows through and the mark stays crisp at favicon size.
// Keep the geometry in sync with `public/trove-mark.svg` and `public/trove-logo.svg`.
export function TroveMark({
	className,
	title,
}: {
	className?: string;
	// Pass a title only when the mark stands alone; next to the "Trove" wordmark
	// it is decorative and hidden from screen readers.
	title?: string;
}) {
	// `useId` keeps the gradient/mask ids unique when several marks share a page;
	// strip the punctuation React puts in ids so `url(#...)` resolves reliably.
	const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
	const tileId = `trove-tile-${id}`;
	const facetsId = `trove-facets-${id}`;

	return (
		<svg
			viewBox="0 0 64 64"
			className={className}
			role={title ? "img" : undefined}
			aria-label={title}
			aria-hidden={title ? undefined : true}
			focusable="false"
		>
			<defs>
				<linearGradient
					id={tileId}
					x1="8"
					y1="4"
					x2="56"
					y2="62"
					gradientUnits="userSpaceOnUse"
				>
					<stop stopColor="#8163EA" />
					<stop offset="1" stopColor="#5B3DC6" />
				</linearGradient>
				<mask id={facetsId}>
					<rect width="64" height="64" fill="#fff" />
					<g
						fill="none"
						stroke="#000"
						strokeWidth="2"
						strokeLinecap="round"
						strokeLinejoin="round"
					>
						<path d="M16.5 19.5h31" />
						<path d="M24 11.5l4.5 8M40 11.5 35.5 19.5" />
						<path d="M28.5 19.5 32 29l3.5-9.5" />
					</g>
				</mask>
			</defs>
			<rect width="64" height="64" rx="18" fill={`url(#${tileId})`} />
			<path
				fill="#fff"
				mask={`url(#${facetsId})`}
				d="M24 11.5h16l7.5 8V51L32 40.5 16.5 51V19.5Z"
			/>
		</svg>
	);
}

// Mark + name, reused by the Settings dialog header and both sign-in layouts.
export function Wordmark() {
	return (
		<div className="flex items-center gap-2.5 px-2">
			<TroveMark className="size-7 shrink-0" />
			<span className="text-xl font-semibold tracking-tight">Trove</span>
		</div>
	);
}
