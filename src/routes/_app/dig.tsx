import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ArrowUp, Sparkles } from "lucide-react";
import { type PointerEvent, useEffect, useState } from "react";
import { GemSticker, StickerCover } from "#/components/stickers";
import { Button } from "#/components/ui/button";
import type { bookmarks } from "#/db/schema.server";
import { useBrokenImage } from "#/hooks/use-broken-image";
import { type DigAction, localDay, savedAgo } from "#/lib/dig";
import { getDomain } from "#/lib/domain";
import { dealDig, decideDig, getSurprise, restoreBookmark } from "#/server/dig";

type Bookmark = typeof bookmarks.$inferSelect;

// CONCEPT: selective SSR. `ssr: false` makes this route's loader and component
// run only in the browser. The loader needs the visitor's local date, which the
// server can't know. Next.js would need a client component that fetches in an
// effect; here the route keeps its normal loader.
export const Route = createFileRoute("/_app/dig")({
	ssr: false,
	loader: async () => {
		const day = localDay();
		return { day, hand: await dealDig({ data: { day } }) };
	},
	component: DigPage,
});

// How far a card must be dragged (in pixels) to count as a decision.
const SIDE = 90;
const UP = 80;

const actionSize = "h-11 px-5 sm:h-14 sm:px-8 sm:text-base sm:font-bold";

// Where the card flies for each decision.
const exits: Record<DigAction, string> = {
	letgo: "translate(-130%, 20px) rotate(-16deg)",
	keep: "translate(130%, 20px) rotate(16deg)",
	open: "translateY(-50%) scale(1.05)",
};

function DigPage() {
	const { day, hand } = Route.useLoaderData();
	const router = useRouter();
	// An extra card from "Surprise me", shown on top of the hand.
	const [surprise, setSurprise] = useState<Bookmark | null>(null);
	const [leaving, setLeaving] = useState<DigAction | null>(null);
	const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
	const [letGo, setLetGo] = useState<Bookmark | null>(null);
	const [error, setError] = useState("");

	const stack = surprise ? [surprise, ...hand.cards] : hand.cards;
	const top = stack[0];

	async function act(action: DigAction) {
		if (!top || leaving) return;
		// Must happen right here, inside the click or key press: browsers block a
		// new tab opened after an `await`.
		if (action === "open") window.open(top.url, "_blank", "noopener");
		setError("");
		setDrag(null);
		setLetGo(null);
		setLeaving(action);
		try {
			await Promise.all([
				decideDig({ data: { day, id: top.id, action } }),
				// Let the card finish flying before it is removed.
				new Promise((resolve) => setTimeout(resolve, 220)),
			]);
			// CONCEPT: `router.invalidate()` reruns the loaders, like Next.js's
			// `router.refresh()`.
			await router.invalidate();
			setSurprise(null);
			if (action === "letgo") setLetGo(top);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "That didn't work");
		} finally {
			setLeaving(null);
		}
	}

	async function undo() {
		if (!letGo) return;
		try {
			await restoreBookmark({ data: { id: letGo.id, day } });
			setLetGo(null);
			await router.invalidate();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "That didn't work");
		}
	}

	async function surpriseMe() {
		setError("");
		try {
			const found = await getSurprise({ data: { day } });
			if (found) setSurprise(found);
			else setError("Nothing else to surprise you with yet");
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "That didn't work");
		}
	}

	// Arrow keys do the same as the buttons. No dependency list on purpose: the
	// listener is replaced on every render so it always sees the current card.
	useEffect(() => {
		function onKey(event: KeyboardEvent) {
			if (event.repeat || event.ctrlKey || event.metaKey || event.altKey)
				return;
			// Arrows inside a field or an open dialog belong to that field.
			const { target } = event;
			if (
				target instanceof Element &&
				target.closest("input, textarea, [role=dialog]")
			) {
				return;
			}
			const action =
				event.key === "ArrowLeft"
					? "letgo"
					: event.key === "ArrowRight"
						? "keep"
						: event.key === "ArrowUp"
							? "open"
							: null;
			if (!action || !top) return;
			event.preventDefault();
			act(action);
		}
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	const dragHandlers = {
		onPointerDown: (event: PointerEvent<HTMLElement>) => {
			if (leaving || event.button !== 0) return;
			event.currentTarget.setPointerCapture(event.pointerId);
			const { clientX, clientY } = event;
			setDrag({ x: 0, y: 0 });
			event.currentTarget.dataset.from = `${clientX},${clientY}`;
		},
		onPointerMove: (event: PointerEvent<HTMLElement>) => {
			if (!drag) return;
			const [x, y] = (event.currentTarget.dataset.from ?? "0,0")
				.split(",")
				.map(Number);
			setDrag({ x: event.clientX - x, y: event.clientY - y });
		},
		onPointerUp: () => {
			if (!drag) return;
			if (drag.x > SIDE) act("keep");
			else if (drag.x < -SIDE) act("letgo");
			else if (drag.y < -UP) act("open");
			else setDrag(null);
		},
		onPointerCancel: () => setDrag(null),
	};

	function topTransform() {
		// With reduced motion the card stays put and is simply replaced.
		if (leaving) {
			return window.matchMedia("(prefers-reduced-motion: reduce)").matches
				? undefined
				: exits[leaving];
		}
		if (drag) {
			return `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 18}deg)`;
		}
		return undefined;
	}

	return (
		<div className="mx-auto flex w-full max-w-sm flex-col items-center gap-5 sm:max-w-lg sm:gap-6 lg:max-w-2xl">
			<header className="flex w-full items-center justify-between gap-3">
				<div className="flex flex-col gap-1">
					<h1 className="font-display text-3xl font-black tracking-tight sm:text-5xl">
						Today's dig
					</h1>
					<p className="text-sm text-muted-foreground sm:text-base">
						{hand.streak > 0
							? `${hand.streak}-day streak`
							: "A few old finds, one minute"}
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					className="h-11 px-4 sm:h-12 sm:px-5 sm:text-base"
					onClick={surpriseMe}
				>
					<Sparkles aria-hidden="true" />
					Surprise me
				</Button>
			</header>

			{top ? (
				<>
					<div className="relative h-96 w-full sm:h-[clamp(24rem,56dvh,40rem)]">
						{stack.map((bookmark, depth) => (
							<DigCard
								key={bookmark.id}
								bookmark={bookmark}
								depth={depth}
								dragging={depth === 0 && drag !== null}
								transform={depth === 0 ? topTransform() : undefined}
								faded={depth === 0 && leaving !== null}
								handlers={depth === 0 ? dragHandlers : undefined}
							/>
						))}
					</div>
					<div className="flex flex-wrap justify-center gap-2">
						<Button
							type="button"
							variant="outline"
							className={actionSize}
							disabled={leaving !== null}
							onClick={() => act("letgo")}
						>
							<ArrowLeft aria-hidden="true" />
							Let go
						</Button>
						<Button
							type="button"
							className={actionSize}
							disabled={leaving !== null}
							onClick={() => act("open")}
						>
							<ArrowUp aria-hidden="true" />
							Open
						</Button>
						<Button
							type="button"
							variant="outline"
							className={actionSize}
							disabled={leaving !== null}
							onClick={() => act("keep")}
						>
							Keep
							<ArrowRight aria-hidden="true" />
						</Button>
					</div>
				</>
			) : (
				<div className="card-surface flex w-full flex-col items-center gap-3 px-6 py-12 text-center sm:py-24">
					<GemSticker className="size-20 sm:size-28 motion-safe:animate-in motion-safe:zoom-in-50" />
					<h2 className="font-display text-2xl font-black">
						{hand.total ? "Chest closed" : "Nothing to dig yet"}
					</h2>
					<p className="text-sm text-muted-foreground">
						{hand.total
							? "You're done for today. Come back tomorrow."
							: "Save a few links and they'll turn up here."}
					</p>
				</div>
			)}

			{hand.total > 0 && (
				<div
					role="img"
					aria-label={`${hand.done} of ${hand.total} done today`}
					className="flex gap-2"
				>
					{Array.from({ length: hand.total }, (_, index) => (
						<GemSticker
							// biome-ignore lint/suspicious/noArrayIndexKey: identical gems, never reordered.
							key={index}
							className={`size-7 sm:size-9 transition-[opacity,scale] ${
								index < hand.done ? "scale-110" : "opacity-35 grayscale"
							}`}
						/>
					))}
				</div>
			)}

			{letGo && (
				<p className="flex max-w-full items-center gap-2 text-sm text-muted-foreground">
					<span className="truncate">Let go: {letGo.title ?? letGo.url}</span>
					<Button type="button" variant="ghost" size="sm" onClick={undo}>
						Undo
					</Button>
				</p>
			)}
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
		</div>
	);
}

// One card of the stack. Cards behind the top one peek out below it and are
// hidden from screen readers.
function DigCard({
	bookmark,
	depth,
	dragging,
	transform,
	faded,
	handlers,
}: {
	bookmark: Bookmark;
	depth: number;
	dragging: boolean;
	transform?: string;
	faded: boolean;
	handlers?: React.ComponentProps<"article">;
}) {
	const { broken, imageProps } = useBrokenImage();
	// A favicon stretched over the card would be a blur: use a sticker instead.
	const image =
		bookmark.image?.includes("google.com/s2/favicons") || broken
			? null
			: bookmark.image;

	return (
		<article
			{...handlers}
			aria-hidden={depth > 0}
			className={`card-surface absolute inset-0 flex flex-col select-none ${
				depth === 0 ? "cursor-grab touch-none" : ""
			} ${dragging ? "cursor-grabbing" : "transition-[transform,opacity] duration-200 motion-reduce:transition-none"}`}
			style={{
				zIndex: 10 - depth,
				opacity: faded ? 0 : 1,
				transform:
					depth > 0
						? `translateY(${depth * 10}px) scale(${1 - depth * 0.04}) rotate(${depth % 2 ? 2 : -2}deg)`
						: transform,
			}}
		>
			{image ? (
				<img
					src={image}
					alt=""
					draggable={false}
					referrerPolicy="no-referrer"
					className="card-media min-h-0 w-full flex-1 object-cover"
					{...imageProps}
				/>
			) : (
				<StickerCover
					seed={getDomain(bookmark.url)}
					className="card-media min-h-0 w-full flex-1 sm:*:size-28"
				/>
			)}
			<div className="flex shrink-0 flex-col gap-2 px-2.5 pt-3 pb-1.5 sm:px-4 sm:pt-4 sm:pb-3">
				<h2 className="line-clamp-2 text-base leading-snug font-semibold tracking-tight sm:text-2xl">
					{bookmark.title ?? bookmark.url}
				</h2>
				<p className="line-clamp-3 text-sm text-muted-foreground sm:text-base">
					{bookmark.summary ?? bookmark.description}
				</p>
				<p className="truncate text-xs font-semibold sm:text-sm">
					{savedAgo(new Date(bookmark.createdAt))} · {getDomain(bookmark.url)}
				</p>
			</div>
		</article>
	);
}
