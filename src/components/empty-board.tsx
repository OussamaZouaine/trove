import { CatchScene, EmptyState } from "#/components/scenes";

// Shown on the board when nothing is saved at all. It replaces the filters,
// which would only frame an empty grid, and points at the field just above it.
export function EmptyBoard() {
	return (
		<EmptyState
			scene={<CatchScene />}
			title="Nothing saved yet"
			text="Paste a link above and it lands here with a preview. Try a video, an article, or anything you would rather not keep open in a tab."
		>
			<span className="rounded-full bg-butter-soft px-3 py-1 text-xs font-semibold text-butter">
				YouTube videos
			</span>
			<span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
				Any web page
			</span>
		</EmptyState>
	);
}
