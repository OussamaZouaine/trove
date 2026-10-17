import { createFileRoute } from "@tanstack/react-router";
import { Upload } from "lucide-react";
import { useState } from "react";

// CONCEPT: file-based routing. This file lives at `src/routes/_app/import.tsx`,
// so it becomes the URL `/import`, and because it sits inside `_app/` it renders
// inside the sidebar layout from `_app.tsx`. Same idea as `app/import/page.tsx`
// in the Next.js app router, but the file name is the route and the export is
// always `Route`. The route tree (`routeTree.gen.ts`) regenerates when the dev
// server sees this file.
export const Route = createFileRoute("/_app/import")({
	component: ImportPage,
});

// Step 1 of Import: pick a file. Reading and parsing it comes next, so for now
// the page only shows which file was chosen.
function ImportPage() {
	const [fileName, setFileName] = useState<string | null>(null);

	return (
		<div className="flex flex-col gap-8">
			<header className="flex flex-col gap-1.5">
				<h1 className="text-3xl font-semibold tracking-tight">
					Import bookmarks
				</h1>
				<p className="text-sm text-muted-foreground">
					Bring in the bookmarks you already have from your browser.
				</p>
			</header>

			{/* The whole drop zone is a <label>, so clicking anywhere on it opens
			    the file picker of the (visually hidden) input inside. `sr-only`
			    hides the input but keeps it reachable by keyboard and screen readers. */}
			<label className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-brand/40 bg-brand-soft px-6 py-14 text-center transition-colors hover:border-brand">
				<span className="flex size-12 items-center justify-center rounded-full bg-background text-brand">
					<Upload className="size-5" aria-hidden="true" />
				</span>
				<span className="text-base font-semibold tracking-tight">
					{fileName ?? "Choose your bookmarks file"}
				</span>
				<span className="text-sm text-muted-foreground">
					An HTML file exported from Chrome, Firefox, Edge or Safari.
				</span>
				<input
					type="file"
					// Browsers export bookmarks as .html (the "Netscape bookmark" format).
					accept=".html,.htm,text/html"
					className="sr-only"
					onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
				/>
			</label>

			<section className="flex max-w-2xl flex-col gap-3 rounded-2xl border bg-card p-6">
				<h2 className="text-base font-semibold tracking-tight">
					How to export
				</h2>
				<ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
					<li>Open your browser's bookmark manager.</li>
					<li>Choose "Export bookmarks" from its menu.</li>
					<li>Save the HTML file, then pick it above.</li>
				</ol>
			</section>
		</div>
	);
}
