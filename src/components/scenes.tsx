// The animated drawings on empty states. Raw colours on purpose: artwork, the
// same in both themes, like the stickers.
import { cn } from "cn";
import { Pause, Play } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "#/components/ui/button";
import { folderColor } from "#/lib/folder-colors";

// The frame of every scene. They loop, so there is a pause button (WCAG 2.2.2);
// with reduced motion nothing moves and the button is gone.
function Scene({
	viewBox,
	pausable = true,
	className,
	children,
}: {
	viewBox: string;
	pausable?: boolean;
	className?: string;
	children: ReactNode;
}) {
	const [paused, setPaused] = useState(false);
	return (
		<div className={cn("relative w-full max-w-md", className)}>
			<svg
				viewBox={viewBox}
				aria-hidden="true"
				className={cn(
					"block w-full overflow-visible",
					paused && "[&_*]:[animation-play-state:paused]!",
				)}
			>
				{children}
			</svg>
			{pausable && (
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="absolute top-0 right-0 text-muted-foreground motion-reduce:hidden"
					aria-label={paused ? "Play animation" : "Pause animation"}
					onClick={() => setPaused(!paused)}
				>
					{paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
				</Button>
			)}
		</div>
	);
}

// Drawn around x 92, from y 16 to 86: scenes move it with a wrapping `translate`.
function Buddy({ glass = false }: { glass?: boolean }) {
	return (
		<g className="motion-safe:animate-scene-hop">
			<path
				d="M70 16h44a8 8 0 018 8v62l-30-17-30 17V24a8 8 0 018-8z"
				fill="#0561c4"
				stroke="#fff"
				strokeWidth="6"
				strokeLinejoin="round"
			/>
			<g
				fill="#fff"
				className="origin-center [transform-box:fill-box] motion-safe:animate-scene-blink"
			>
				<circle cx="82" cy="39" r="4.5" />
				<circle cx="102" cy="39" r="4.5" />
			</g>
			<circle cx="92" cy="54" r="4" fill="#fff" />
			{glass && (
				<g fill="none" strokeLinecap="round">
					<path d="M128 66l-13 14" stroke="#1c1e23" strokeWidth="7" />
					<circle
						cx="138"
						cy="54"
						r="17"
						fill="#cfe6ff"
						fillOpacity=".75"
						stroke="#1c1e23"
						strokeWidth="5"
					/>
					<path d="M129 50a10 10 0 018-6" stroke="#fff" strokeWidth="4" />
				</g>
			)}
			<path d="M52 8l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#fbd34d" />
		</g>
	);
}

function Ground() {
	return (
		<ellipse cx="210" cy="172" rx="200" ry="9" className="fill-foreground/8" />
	);
}

const lift =
	"origin-bottom [transform-box:fill-box] motion-safe:animate-scene-lift";

// The buddy walks along three cards, lifting each one and finding nothing. The
// walk's 118px steps are the distance between the cards.
export function LookingScene({
	pausable,
	className,
}: {
	pausable?: boolean;
	className?: string;
}) {
	return (
		<Scene viewBox="0 -34 420 224" pausable={pausable} className={className}>
			<Ground />
			<g className="fill-muted-foreground font-display text-2xl font-black [text-anchor:middle]">
				<text x="92" y="162" className="motion-safe:animate-scene-dust">
					· ?
				</text>
				<text
					x="210"
					y="164"
					className="motion-safe:animate-scene-dust motion-safe:[animation-delay:0.6s]"
				>
					· ·
				</text>
				<text
					x="328"
					y="162"
					className="motion-safe:animate-scene-dust motion-safe:[animation-delay:1.2s]"
				>
					? ·
				</text>
			</g>
			<g className={lift}>
				<g transform="rotate(-5 92 130)">
					<Card x={44} y={86} fill="#b7a4fb" />
					<circle cx="92" cy="127" r="14" fill="#fff" opacity=".65" />
				</g>
			</g>
			<g className={`${lift} motion-safe:[animation-delay:2s]`}>
				<Card x={162} y={88} fill="#10b981" />
				<path d="M200 114l22 15-22 15z" fill="#fff" opacity=".8" />
			</g>
			<g className={`${lift} motion-safe:[animation-delay:4s]`}>
				<g transform="rotate(5 328 130)">
					<Card x={280} y={86} fill="#ff6b57" />
					<path
						d="M304 118h48M304 132h48M304 146h30"
						stroke="#fff"
						strokeWidth="7"
						strokeLinecap="round"
						opacity=".7"
					/>
				</g>
			</g>
			<g transform="translate(0 -30)">
				<g className="motion-safe:animate-scene-walk">
					<Buddy glass />
				</g>
			</g>
		</Scene>
	);
}

function Card({ x, y, fill }: { x: number; y: number; fill: string }) {
	return (
		<rect
			x={x}
			y={y}
			width="96"
			height="82"
			rx="16"
			fill={fill}
			stroke="#fff"
			strokeWidth="5"
		/>
	);
}

// Cards drop one at a time and the buddy catches them.
export function CatchScene() {
	// Without motion only the first card shows, resting where it lands.
	const cards = [
		{ fill: "#fbd34d", look: "" },
		{ fill: "#ff6b57", look: "opacity-0 motion-safe:[animation-delay:2s]" },
		{ fill: "#10b981", look: "opacity-0 motion-safe:[animation-delay:4s]" },
	];
	return (
		<Scene viewBox="0 -34 420 224">
			<Ground />
			<g transform="translate(118 82)">
				<Buddy />
			</g>
			{cards.map(({ fill, look }) => (
				<g key={fill} className={`motion-safe:animate-scene-catch ${look}`}>
					<rect
						x="172"
						y="34"
						width="76"
						height="58"
						rx="13"
						fill={fill}
						stroke="#fff"
						strokeWidth="5"
					/>
					<path
						d="M188 56h44M188 70h28"
						stroke="#fff"
						strokeWidth="6"
						strokeLinecap="round"
					/>
				</g>
			))}
		</Scene>
	);
}

// The buddy pops out of the collection's own folder.
export function FolderScene({
	color,
	tone,
}: {
	color: string | null;
	tone: number;
}) {
	const { front, back } = folderColor(color, tone);
	return (
		<Scene viewBox="0 0 420 190">
			<Ground />
			<path
				d="M116 70a14 14 0 0114-14h50l18 18h92a14 14 0 0114 14v70a14 14 0 01-14 14H130a14 14 0 01-14-14z"
				fill={back}
			/>
			<g transform="translate(118 44)">
				<g className="motion-safe:animate-scene-peek">
					<Buddy />
				</g>
			</g>
			<rect
				x="108"
				y="106"
				width="204"
				height="66"
				rx="16"
				fill={front}
				stroke="#fff"
				strokeWidth="5"
			/>
		</Scene>
	);
}

// The buddy checks an empty bin.
export function BinScene() {
	return (
		<Scene viewBox="0 0 420 190">
			<Ground />
			<g stroke="#fff" strokeWidth="5" strokeLinejoin="round">
				<path
					d="M222 100h90l-8 62a12 12 0 01-12 10h-50a12 12 0 01-12-10z"
					fill="#ff6b57"
				/>
				<g className="motion-safe:animate-scene-lid [transform-box:fill-box] origin-bottom-right">
					<path d="M214 84h34l6-12h26l6 12h34v16H214z" fill="#ff8a7a" />
				</g>
				<path
					d="M248 116v38M267 116v38M286 116v38"
					strokeLinecap="round"
					opacity=".7"
				/>
			</g>
			<g transform="translate(48 84)">
				<Buddy glass />
			</g>
		</Scene>
	);
}

export function EmptyState({
	scene,
	title,
	text,
	children,
}: {
	scene: ReactNode;
	title: ReactNode;
	text: ReactNode;
	children?: ReactNode;
}) {
	return (
		<div className="flex flex-col items-center gap-3 py-8 text-center">
			{scene}
			<h2 className="max-w-full font-display text-2xl font-black tracking-tight break-words">
				{title}
			</h2>
			<p className="max-w-md text-sm text-muted-foreground">{text}</p>
			{children && (
				<div className="mt-2 flex flex-wrap justify-center gap-3">
					{children}
				</div>
			)}
		</div>
	);
}
