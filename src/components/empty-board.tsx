import { Gem } from "lucide-react";

// Shown on the board when nothing is saved at all (the "Board screen · empty"
// design). It replaces the "Recently saved" list and filters, which would only
// frame an empty grid, and points at the add panel just above it.
export function EmptyBoard() {
	return (
		<section className="flex flex-col items-center gap-4 px-4 py-16 text-center">
			<span className="flex size-18 items-center justify-center rounded-full bg-brand-soft text-brand">
				<Gem className="size-8" aria-hidden="true" />
			</span>
			<div className="flex max-w-sm flex-col gap-1.5">
				<h2 className="text-xl font-semibold tracking-tight">
					Nothing saved yet
				</h2>
				<p className="text-sm text-muted-foreground">
					Paste a link above and it lands here with a preview. Try a video, an
					article, or anything you would rather not keep open in a tab.
				</p>
			</div>
			<div className="flex gap-2">
				<span className="rounded-full bg-butter-soft px-3 py-1 text-xs font-semibold text-butter">
					YouTube videos
				</span>
				<span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
					Any web page
				</span>
			</div>
		</section>
	);
}
