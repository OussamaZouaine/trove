// The sign-in page's animated half: a crowded row of browser tabs empties into
// a library of saved cards, and the memory meter drops as they go. It shows what
// the app is for without a sentence of explanation. Everything in it is made up.
import { PauseIcon, PlayIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { StarSticker } from "#/components/stickers";
import { Wordmark } from "#/components/trove-logo";
import { Button } from "#/components/ui/button";

const finds = [
	{ title: "How bread rises", color: "bg-poster-butter text-poster-ink" },
	{ title: "Desk setup", color: "bg-poster-coral text-poster-ink" },
	{ title: "CSS tricks", color: "bg-poster-blue text-white" },
	{ title: "Lisbon guide", color: "bg-poster-mint text-poster-ink" },
	{ title: "Lo-fi mix", color: "bg-poster-lilac text-poster-ink" },
	{ title: "Cat doors", color: "bg-poster-coral text-poster-ink" },
	{ title: "Sourdough", color: "bg-poster-butter text-poster-ink" },
	{ title: "That paper", color: "bg-poster-mint text-poster-ink" },
];

// Where card `i` waits before it is saved: on top of its tab, relative to its
// own slot in the four-wide grid. Saved tabs collapse, so the tab about to leave
// is always the first of those left. The pixel height follows the fixed heights
// of the window, the gap and the cards below; change them together.
function onItsTab(i: number) {
	const x = (2 / (finds.length - i) - ((i % 4) + 0.5)) * 100;
	const y = 125 + Math.floor(i / 4) * 64;
	return `translate(${x}%, -${y}px) scale(0.35)`;
}

export function SignInShow() {
	// How many tabs have become cards. The whole picture is drawn from this.
	const [saved, setSaved] = useState(0);
	const [paused, setPaused] = useState(false);

	useEffect(() => {
		// No animation for people who asked for none: show the finished library.
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			setSaved(finds.length);
			return;
		}
		if (paused) return;
		// A beat before the first save, and a longer look at the full library.
		const delay = saved === 0 ? 900 : saved === finds.length ? 3200 : 520;
		const timer = setTimeout(
			() => setSaved(saved === finds.length ? 0 : saved + 1),
			delay,
		);
		return () => clearTimeout(timer);
	}, [saved, paused]);

	const left = finds.length - saved;

	return (
		<aside className="relative flex flex-col gap-3 overflow-hidden bg-brand-soft p-4 lg:basis-[48%] lg:justify-between lg:gap-10 lg:p-12">
			<div className="flex items-center justify-between">
				<div className="-ml-2">
					<Wordmark />
				</div>
				<div className="flex items-center gap-3">
					{/* Anything that moves by itself needs a way to stop it. */}
					<Button
						type="button"
						variant="ghost"
						size="icon"
						onClick={() => setPaused(!paused)}
						aria-label={paused ? "Play animation" : "Pause animation"}
						className="text-muted-foreground motion-reduce:hidden"
					>
						{paused ? <PlayIcon /> : <PauseIcon />}
					</Button>
					{/* Tips the other way on every save. */}
					<StarSticker
						className={`size-12 transition-transform duration-300 ease-release motion-reduce:transition-none ${saved % 2 ? "scale-115 rotate-12" : "-rotate-12"}`}
					/>
				</div>
			</div>

			<div aria-hidden="true" className="mx-auto w-full max-w-lg">
				<div className="h-25 rounded-2xl bg-card shadow-lg">
					<div className="relative flex h-11 gap-0.5 px-2.5 pt-2.5">
						{left === 0 && (
							<span className="absolute inset-0 flex items-center justify-center pt-2 text-xs font-semibold text-muted-foreground">
								Every tab closed
							</span>
						)}
						{finds.map((find, i) => (
							<div
								key={find.title}
								className={`flex min-w-0 items-center justify-center overflow-hidden rounded-t-lg bg-muted ${i < saved ? "grow-0 basis-0 opacity-0 transition-[flex-grow,opacity] duration-500" : "grow basis-0"}`}
							>
								<span className={`size-3 shrink-0 rounded-sm ${find.color}`} />
							</div>
						))}
					</div>
					<div className="flex h-14 items-center gap-3 px-4 text-xs font-semibold text-muted-foreground">
						RAM
						<div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
							<div
								className={`h-full rounded-full transition-[width,background-color] duration-500 motion-reduce:transition-none ${left > 4 ? "bg-poster-coral" : left > 1 ? "bg-poster-butter" : "bg-poster-mint"}`}
								style={{ width: `${18 + (left / finds.length) * 74}%` }}
							/>
						</div>
						<span className="w-14 text-right font-display text-base font-black text-foreground tabular-nums">
							{(0.6 + left * 0.45).toFixed(1)} GB
						</span>
					</div>
				</div>

				<div className="mt-6 grid grid-cols-4 gap-2">
					{finds.map((find, i) => (
						<div
							key={find.title}
							className="relative h-14 rounded-2xl border-2 border-foreground/10 border-dashed"
						>
							{/* Only the way in is animated, so the loop restarts at once. */}
							<div
								className={`absolute -inset-0.5 flex items-end rounded-2xl px-2.5 py-2 font-display text-xs leading-tight font-black shadow-md ${find.color} ${i < saved ? "z-10 transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.3,1.35,0.5,1)] motion-reduce:transition-none" : "opacity-0"}`}
								style={{
									transform:
										i < saved ? `rotate(${i % 2 ? 2 : -2}deg)` : onItsTab(i),
								}}
							>
								{find.title}
							</div>
						</div>
					))}
				</div>
			</div>

			{/* On a phone the form needs the room. */}
			<div className="hidden flex-col gap-4 lg:flex">
				<p className="font-display text-5xl leading-[1.05] font-black tracking-tight">
					Close the tab.
					<br />
					Keep the find.
				</p>
				<p className="max-w-md text-lg text-muted-foreground">
					Links and videos, saved with a preview.
				</p>
			</div>
		</aside>
	);
}
