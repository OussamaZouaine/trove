// The small pieces the wall and the list rows share.

// A hairline inside the image edge keeps bright previews from bleeding into the
// card surface. Pure black/white at 10% (not a tinted neutral, which picks up
// color from the image and reads as dirt).
export const imageOutline =
	"outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10";

// Select-mode state for one item, shared by wall tiles and list rows.
export type Selection = { selected: boolean; onToggle: () => void };

// The small pill that tells what a bookmark is. Colors come from the design
// system: butter for videos, amethyst for links (mint is reserved for articles).
// Exported because the list view (bookmark-row.tsx) shows the same pill.
export function KindTag({ kind }: { kind: "video" | "link" }) {
	const styles =
		kind === "video"
			? "bg-butter-soft text-butter"
			: "bg-brand-soft text-brand";
	return (
		<span
			className={`inline-flex h-6 w-fit items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold ${styles}`}
		>
			{/* currentColor makes the dot match the text color of the tag */}
			<span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
			{kind === "video" ? "Video" : "Link"}
		</span>
	);
}
