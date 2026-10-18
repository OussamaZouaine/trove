import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { importBookmarks } from "#/server/import";

type Summary = Awaited<ReturnType<typeof importBookmarks>>;

// CONCEPT: file-based routing. This file lives at `src/routes/_app/import.tsx`,
// so it becomes the URL `/import`, and because it sits inside `_app/` it renders
// inside the sidebar layout from `_app.tsx`. Same idea as `app/import/page.tsx`
// in the Next.js app router, but the file name is the route and the export is
// always `Route`. The route tree (`routeTree.gen.ts`) regenerates when the dev
// server sees this file.
export const Route = createFileRoute("/_app/import")({
	component: ImportPage,
});

// Pick a bookmarks file, send its text to the server, show what happened.
function ImportPage() {
	const router = useRouter();
	const runImport = useServerFn(importBookmarks);
	const [file, setFile] = useState<File | null>(null);
	// On by default: folders are the part of a big export worth keeping.
	const [useFolders, setUseFolders] = useState(true);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [summary, setSummary] = useState<Summary | null>(null);

	async function handleImport() {
		if (!file) return;
		setBusy(true);
		setError("");
		setSummary(null);
		try {
			// `File.text()` reads the file in the browser; only its text is sent.
			// The server does the parsing (it has cheerio, and never trusts the client).
			setSummary(
				await runImport({ data: { html: await file.text(), useFolders } }),
			);
			// The board's loader data is now stale, so refresh it (see index.tsx).
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setBusy(false);
		}
	}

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
					{file?.name ?? "Choose your bookmarks file"}
				</span>
				<span className="text-sm text-muted-foreground">
					An HTML file exported from Chrome, Firefox, Edge or Safari.
				</span>
				<input
					type="file"
					// Browsers export bookmarks as .html (the "Netscape bookmark" format).
					accept=".html,.htm,text/html"
					className="sr-only"
					onChange={(e) => {
						setFile(e.target.files?.[0] ?? null);
						// A new file makes the previous result misleading.
						setSummary(null);
						setError("");
					}}
				/>
			</label>

			<div className="flex flex-col items-start gap-3">
				<label className="flex max-w-2xl cursor-pointer items-start gap-3 text-sm">
					<input
						type="checkbox"
						checked={useFolders}
						onChange={(e) => setUseFolders(e.target.checked)}
						className="mt-0.5 size-4 accent-brand"
					/>
					<span className="flex flex-col gap-0.5">
						<span className="font-medium">Sort into collections by folder</span>
						<span className="text-muted-foreground">
							Each folder in the file becomes a collection. Links you already
							saved are filed too, unless you put them in a collection yourself.
							Browser folders like "Bookmarks Toolbar" are ignored.
						</span>
					</span>
				</label>
				<Button
					type="button"
					onClick={handleImport}
					disabled={!file || busy}
					className="h-11 px-5"
				>
					{busy ? "Importing..." : "Import"}
				</Button>
				{/* role="alert" makes screen readers announce the error. */}
				{error && (
					<p role="alert" className="text-sm font-medium text-destructive">
						{error}
					</p>
				)}
				{summary && <ImportSummary summary={summary} />}
			</div>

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

// What the import did, in plain numbers. Nothing is hidden: skipped links are
// counted too, so a smaller board than the file isn't a mystery.
function ImportSummary({ summary }: { summary: Summary }) {
	return (
		// <output> has an implicit "status" role, so screen readers announce it.
		<output className="flex max-w-2xl flex-col gap-1 rounded-2xl bg-mint-soft p-4 text-sm">
			<p className="font-semibold">
				Imported {summary.imported} of {summary.found} bookmarks.
			</p>
			<p className="text-muted-foreground">
				{summary.duplicates} already saved or repeated, {summary.invalid}{" "}
				skipped (not web links).
			</p>
			{summary.collections > 0 && (
				<p className="text-muted-foreground">
					Sorted into {summary.collections}{" "}
					{summary.collections === 1 ? "collection" : "collections"}
					{summary.filed > 0 && `, ${summary.filed} existing filed`}.
				</p>
			)}
			<Link to="/" className="font-medium text-brand hover:underline">
				See them on your board
			</Link>
		</output>
	);
}
