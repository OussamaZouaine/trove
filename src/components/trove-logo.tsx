// Trove's brand mark: a bookmark with a face and a gold sparkle, die-cut like
// the other stickers. Raw colours on purpose: it is artwork, the same in both
// themes. Keep the geometry in sync with `public/trove-mark.svg` and the two
// `public/trove-logo*.svg` lockups.
import type { AnimationEvent, FocusEvent, PointerEvent } from "react";
import { cn } from "#/lib/utils";

// Spread on whatever wraps the mark and word. An attribute instead of `:hover`
// so the jump finishes when the pointer leaves halfway, rather than snapping
// back. The animations are in styles.css.
const start = (element: HTMLElement) => {
	element.dataset.logoPlay = "";
};
export const logoPlay = {
	onPointerEnter: (event: PointerEvent<HTMLElement>) =>
		start(event.currentTarget),
	onFocus: (event: FocusEvent<HTMLElement>) => {
		if (event.currentTarget.matches(":focus-visible"))
			start(event.currentTarget);
	},
	// The jump is the longest of them, so its end means everything is done.
	onAnimationEnd: (event: AnimationEvent<HTMLElement>) => {
		if (event.animationName === "logo-jump")
			delete event.currentTarget.dataset.logoPlay;
	},
};

// The name, one span per letter so they can hop in a wave.
export function TroveWord({ className }: { className?: string }) {
	return (
		<span className={className}>
			<span className="sr-only">trove</span>
			<span aria-hidden="true">
				{[..."trove"].map((letter, index) => (
					<span
						key={letter}
						className="logo-letter"
						style={{ animationDelay: `${180 + index * 55}ms` }}
					>
						{letter}
					</span>
				))}
			</span>
		</span>
	);
}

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
			className={cn("logo-mark overflow-visible", className)}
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
				<circle className="logo-wink" cx="37" cy="25" r="3.8" />
			</g>
			<path
				className="logo-grin"
				fill="none"
				stroke="#17130f"
				strokeWidth="3.5"
				d="M24 33q6 6 12 0"
			/>
			<path
				className="logo-star"
				fill="#ffc247"
				strokeWidth="4"
				d="M50 3l3.200 7.800L61 14l-7.800 3.200L50 25l-3.200-7.800L39 14l7.800-3.200z"
			/>
			{/* Two small stars the sparkle throws off; unseen at rest. */}
			<g fill="#ffc247" strokeWidth="3">
				<path
					className="logo-spark logo-spark-up"
					d="M50 9l1.500 3.500L55 14l-3.500 1.500L50 19l-1.500-3.500L45 14l3.500-1.500z"
				/>
				<path
					className="logo-spark logo-spark-side"
					d="M50 9l1.500 3.500L55 14l-3.500 1.500L50 19l-1.500-3.500L45 14l3.500-1.500z"
				/>
			</g>
		</svg>
	);
}

// Mark + name, used by both sign-in layouts.
export function Wordmark() {
	return (
		<div className="flex w-fit items-center gap-2 px-2" {...logoPlay}>
			<TroveMark className="size-10 shrink-0" />
			<TroveWord className="font-display text-3xl font-black tracking-tight" />
		</div>
	);
}
