import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Maximize2, Minimize2, X } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { BookmarkSticker } from "#/components/stickers";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import { resumeAt } from "#/lib/duration";
import { playerKey } from "#/lib/player-keys";
import { saveVideoPosition } from "#/server/queue";

const PLAYER_ORIGIN = "https://www.youtube.com";
// How often the position is written while the video plays, so closing the whole
// tab loses little.
const SAVE_EVERY_MS = 15_000;

// Whether the player fills the window, remembered per device.
const BIG_KEY = "video-big";

const roundButton =
	"size-11 shrink-0 rounded-full bg-background text-foreground shadow-md";

// The player, mounted only while the dialog is open. It follows where the video
// is so it can resume there next time.
//
// YouTube's player reports its time through `postMessage` once asked to with a
// "listening" message. That is what their iframe_api script does underneath;
// doing it here keeps a third-party script out of our page.
function Player({
	id,
	embedUrl,
	title,
	startAt,
	big,
}: {
	id?: number;
	embedUrl: string;
	title: string;
	startAt: number | null;
	big: boolean;
}) {
	const router = useRouter();
	const save = useServerFn(saveVideoPosition);
	const frame = useRef<HTMLIFrameElement>(null);
	// `played`: until the video runs, the player reports time 0 even when it was
	// asked to start further in, and saving that would erase the resume point.
	const at = useRef({
		time: startAt ?? 0,
		duration: 0,
		played: false,
		// The rest is only for the keyboard shortcuts.
		playing: false,
		volume: 100,
		muted: false,
		rate: 1,
		captions: false,
	});
	// Fixed for this viewing: a refresh of the page's data must not change the
	// `src`, which would restart the video.
	const [src] = useState(
		() =>
			`${embedUrl}?autoplay=1&enablejsapi=1${startAt ? `&start=${startAt}` : ""}`,
	);

	useEffect(() => {
		let saved: number | null | undefined;
		let wrote = false;
		const store = async () => {
			const { time, duration, played } = at.current;
			if (id === undefined || !played || !duration) return;
			const position = resumeAt(time, duration);
			if (position === saved) return;
			try {
				await save({
					data: { id, position, duration: Math.round(duration) },
				});
				saved = position;
				wrote = true;
			} catch {
				// Losing a resume point is not worth interrupting the video for.
			}
		};
		const listen = (event: MessageEvent) => {
			if (event.source !== frame.current?.contentWindow) return;
			if (event.origin !== PLAYER_ORIGIN) return;
			try {
				const { info } = JSON.parse(event.data);
				if (typeof info?.currentTime === "number") {
					at.current.time = info.currentTime;
				}
				if (info?.duration > 0) at.current.duration = info.duration;
				// 1 is "playing", 3 buffering.
				if (info?.playerState === 1) at.current.played = true;
				if (typeof info?.playerState === "number") {
					at.current.playing = [1, 3].includes(info.playerState);
				}
				if (typeof info?.volume === "number") at.current.volume = info.volume;
				if (typeof info?.muted === "boolean") at.current.muted = info.muted;
				if (info?.playbackRate) at.current.rate = info.playbackRate;
				// Sent when captions load, not when they are turned off.
				if (info?.captions?.track) {
					at.current.captions = Boolean(info.captions.track.languageCode);
				}
			} catch {
				// Not one of the player's JSON messages.
			}
		};
		window.addEventListener("message", listen);
		const timer = setInterval(store, SAVE_EVERY_MS);
		return () => {
			window.removeEventListener("message", listen);
			clearInterval(timer);
			// Refresh so "Continue watching" and the next opening see it.
			// `wrote`, not this last save: the timer may have stored it already.
			void store().then(() => {
				if (wrote) router.invalidate();
			});
		};
	}, [id, save, router]);

	// YouTube's shortcuts, pressed while the dialog rather than the frame has the
	// keyboard: pass them on to the player.
	useEffect(() => {
		const dialog = frame.current?.closest<HTMLElement>('[role="dialog"]');
		const press = (event: KeyboardEvent) => {
			if (event.defaultPrevented || event.altKey) return;
			// Ctrl/Cmd+C also toggles captions, unless there is text to copy.
			const key = event.key.toLowerCase();
			if (event.ctrlKey || event.metaKey) {
				if (key !== "c" || window.getSelection()?.toString()) return;
			}
			// Space still presses a button someone tabbed to.
			const target = event.target as HTMLElement;
			if (
				key === " " &&
				target.matches("a:focus-visible, button:focus-visible")
			)
				return;
			// Holding a toggle down must not flicker it.
			if (event.repeat && [" ", "k", "m", "c", "f"].includes(key)) return;
			if (key === "f") {
				event.preventDefault();
				if (document.fullscreenElement) void document.exitFullscreen();
				else void frame.current?.requestFullscreen();
				return;
			}
			const action = playerKey(event.key, at.current);
			if (!action) return;
			event.preventDefault();
			Object.assign(at.current, action.next);
			for (const [func, ...args] of action.commands) {
				frame.current?.contentWindow?.postMessage(
					JSON.stringify({ event: "command", func, args }),
					PLAYER_ORIGIN,
				);
			}
		};
		dialog?.addEventListener("keydown", press);
		return () => dialog?.removeEventListener("keydown", press);
	}, []);

	// Keys pressed inside YouTube's frame never reach this page, so after a
	// click on the video Escape and the shortcuts above would do nothing: take
	// the focus back. Only after a mouse click (the pointer is over the frame),
	// so tabbing into the player still works.
	useEffect(() => {
		const reclaim = () =>
			setTimeout(() => {
				if (document.fullscreenElement) return;
				if (document.activeElement !== frame.current) return;
				frame.current
					?.closest<HTMLElement>('[role="dialog"]')
					?.focus({ preventScroll: true });
			});
		const clickedIn = () => {
			if (frame.current?.matches(":hover")) reclaim();
		};
		window.addEventListener("blur", clickedIn);
		document.addEventListener("fullscreenchange", reclaim);
		return () => {
			window.removeEventListener("blur", clickedIn);
			document.removeEventListener("fullscreenchange", reclaim);
		};
	}, []);

	return (
		<iframe
			ref={frame}
			// `autoplay=1`: opening the dialog was a click, which counts as the
			// user gesture browsers require for autoplay.
			src={src}
			title={title}
			className={`aspect-video w-full bg-black ${big ? "sm:aspect-auto sm:h-full" : ""}`}
			allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
			allowFullScreen
			onLoad={() =>
				frame.current?.contentWindow?.postMessage(
					JSON.stringify({
						event: "listening",
						id: id ?? 0,
						channel: "widget",
					}),
					PLAYER_ORIGIN,
				)
			}
		/>
	);
}

// Plays a saved YouTube video in a modal (shadcn Dialog, UI SDK underneath)
// instead of inside the card. `children` is whatever should open it: the card's
// thumbnail button or the list row's thumbnail.
//
// Why a dialog: the player gets a big 16:9 stage that doesn't depend on the
// card's size, the board doesn't reflow when a video starts, and Escape or a
// click outside closes it.
//
// It also keeps the "facade" idea this app relies on: UI SDK only mounts the
// dialog's content while it is OPEN, so no YouTube player (scripts, network,
// memory) exists until you click, and closing unmounts the iframe, which
// stops the video. Many videos on one board stay cheap, which is the whole
// point of an app that exists to stop tabs from eating RAM.
export function VideoDialog({
	id,
	startAt,
	embedUrl,
	url,
	title,
	channel,
	children,
}: {
	// The bookmark, to remember where it was left. A video that is not saved
	// (from a followed channel) has none and always starts at the beginning.
	id?: number;
	startAt: number | null;
	embedUrl: string;
	// The original watch URL, for the "Open on YouTube" link.
	url: string;
	title: string;
	// For YouTube bookmarks the description column holds the channel name.
	channel?: string | null;
	children: ReactElement;
}) {
	const [big, setBig] = useState(false);
	// Read on opening, not on first render: the server has no localStorage.
	// Storage can be blocked (private windows); the size is then not remembered.
	const readSize = (open: boolean) => {
		if (!open) return;
		try {
			setBig(localStorage.getItem(BIG_KEY) === "1");
		} catch {}
	};
	const toggleSize = () => {
		setBig(!big);
		try {
			localStorage.setItem(BIG_KEY, big ? "0" : "1");
		} catch {}
	};

	return (
		<Dialog onOpenChange={readSize}>
			<DialogTrigger render={children} />
			{/* Our own header replaces the default close button, which would sit on
			    top of the video. The sticker stays up here for the same reason:
			    YouTube's controls are along the player's edges. */}
			<DialogContent
				showCloseButton={false}
				// The keyboard starts on the dialog, not on its first button, so
				// Space plays and pauses straight away.
				initialFocus="content"
				// Every big class starts at `sm`: a phone's player is full width already.
				className={`gap-2 rounded-[28px] p-2 ${
					big
						? "sm:flex sm:h-[calc(100dvh-1rem)] sm:w-[calc(100vw-1rem)] sm:max-w-none sm:flex-col"
						: "sm:max-w-4xl"
				}`}
			>
				<div
					className={`relative flex items-center gap-3 rounded-[22px] bg-brand-soft p-3 sm:gap-4 sm:px-5 ${big ? "sm:py-2" : ""}`}
				>
					{!big && (
						<BookmarkSticker className="hidden size-14 shrink-0 -rotate-12 animate-in spin-in-45 zoom-in-50 duration-500 ease-release motion-reduce:animate-none sm:block" />
					)}
					<div className="flex min-w-0 grow flex-col items-start gap-1.5">
						<DialogTitle
							className={`line-clamp-2 font-display text-lg leading-tight font-black tracking-tight break-words sm:text-xl ${big ? "sm:line-clamp-1" : ""}`}
						>
							{title}
						</DialogTitle>
						{/* A description for screen readers: the channel name is the most
						    useful one, with a fallback. */}
						<DialogDescription
							className={`max-w-full truncate rounded-full bg-background px-3 py-1 text-xs font-medium ${big ? "sm:sr-only" : ""}`}
						>
							{channel ? `${channel} · YouTube video` : "YouTube video"}
						</DialogDescription>
					</div>
					<Button
						type="button"
						variant="secondary"
						size="icon-lg"
						title={big ? "Smaller player" : "Bigger player"}
						aria-label={big ? "Smaller player" : "Bigger player"}
						className={`${roundButton} hidden sm:inline-flex`}
						onClick={toggleSize}
					>
						{big ? (
							<Minimize2 aria-hidden="true" />
						) : (
							<Maximize2 aria-hidden="true" />
						)}
					</Button>
					<Button
						variant="secondary"
						size="icon-lg"
						title="Open on YouTube"
						className={roundButton}
						render={
							// biome-ignore lint/a11y/useAnchorContent: the Button's icon and aria-label supply the content.
							<a
								href={url}
								target="_blank"
								rel="noopener noreferrer"
								aria-label="Open on YouTube"
							/>
						}
					>
						<ExternalLink aria-hidden="true" />
					</Button>
					<DialogClose
						render={
							<Button
								type="button"
								variant="secondary"
								size="icon-lg"
								className={`${roundButton} transition-transform hover:rotate-90 motion-reduce:transform-none`}
								aria-label="Close"
							/>
						}
					>
						<X aria-hidden="true" />
					</DialogClose>
				</div>
				<div
					className={`overflow-hidden rounded-[22px] ${big ? "sm:min-h-0 sm:flex-1" : ""}`}
				>
					<Player
						id={id}
						embedUrl={embedUrl}
						title={title}
						startAt={startAt}
						big={big}
					/>
				</div>
			</DialogContent>
		</Dialog>
	);
}
