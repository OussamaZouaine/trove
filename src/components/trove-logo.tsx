// Trove's brand mark: a bookmark with a face and a gold sparkle, die-cut like
// the other stickers. Raw colours on purpose: it is artwork, the same in both
// themes. Keep the geometry in sync with `public/trove-mark.svg` and the two
// `public/trove-logo*.svg` lockups.
export function TroveMark({
	className,
	title,
}: {
	className?: string;
	// Pass a title only when the mark stands alone; next to the "Trove" wordmark
	// it is decorative and hidden from screen readers.
	title?: string;
}) {
	return (
		<svg
			viewBox="0 0 64 64"
			className={className}
			role={title ? "img" : undefined}
			aria-label={title}
			aria-hidden={title ? undefined : true}
			focusable="false"
			stroke="#fff"
			strokeWidth="5"
			strokeLinejoin="round"
			strokeLinecap="round"
			paintOrder="stroke"
			style={{ filter: "drop-shadow(0 2px 2px rgb(0 0 0 / 0.22))" }}
		>
			<path
				fill="#4f9dff"
				d="M13 9h34a3 3 0 0 1 3 3v46L30 46 10 58V12a3 3 0 0 1 3-3z"
			/>
			<g stroke="none" fill="#17130f">
				<circle cx="23" cy="25" r="3.8" />
				<circle cx="37" cy="25" r="3.8" />
			</g>
			<path
				fill="none"
				stroke="#17130f"
				strokeWidth="3.5"
				d="M24 33q6 6 12 0"
			/>
			<path
				fill="#ffc247"
				strokeWidth="4"
				d="M50 3l3.200 7.800L61 14l-7.800 3.200L50 25l-3.200-7.800L39 14l7.800-3.200z"
			/>
		</svg>
	);
}

// Mark + name, used by both sign-in layouts.
export function Wordmark() {
	return (
		<div className="flex items-center gap-2 px-2">
			<TroveMark className="size-10 shrink-0" />
			<span className="font-display text-3xl font-black tracking-tight">
				trove
			</span>
		</div>
	);
}
