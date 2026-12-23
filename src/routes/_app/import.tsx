import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { FolderSticker } from "#/components/stickers";
import { Button } from "#/components/ui/button";
import { importBookmarks, previewImport } from "#/server/import";

type Summary = Awaited<ReturnType<typeof importBookmarks>>;
type Preview = Awaited<ReturnType<typeof previewImport>>;

// CONCEPT: file-based routing. This file lives at `src/routes/_app/import.tsx`,
// so it becomes the URL `/import`, and because it sits inside `_app/` it renders
// inside the sidebar layout from `_app.tsx`. Same idea as `app/import/page.tsx`
// in the Next.js app router, but the file name is the route and the export is
// always `Route`. The route tree (`routeTree.gen.ts`) regenerates when the dev
// server sees this file.
export const Route = createFileRoute("/_app/import")({
	component: ImportPage,
});

// Two steps: pick a file and review what it contains (nothing saved yet), then
// confirm. The preview comes from `previewImport`, the save from `importBookmarks`.
function ImportPage() {
	const router = useRouter();
	const runPreview = useServerFn(previewImport);
	const runImport = useServerFn(importBookmarks);
	const [file, setFile] = useState<File | null>(null);
	const [preview, setPreview] = useState<Preview | null>(null);
	// Folders the user unticked. Stored as "excluded" (not "included") so a fresh
	// preview starts with every folder ticked and nothing to initialise.
	const [excluded, setExcluded] = useState<Set<string>>(new Set());
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [summary, setSummary] = useState<Summary | null>(null);

	async function handleReview() {
		if (!file) return;
		setBusy(true);
		setError("");
		setSummary(null);
		try {
			// `File.text()` reads the file in the browser; only its text is sent.
			// The server does the parsing (it has cheerio, and never trusts the client).
			setPreview(await runPreview({ data: { html: await file.text() } }));
			setExcluded(new Set());
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setBusy(false);
		}
	}

	async function handleImport() {
		if (!file || !preview) return;
		setBusy(true);
		setError("");
		try {
			// The file is sent again instead of kept on the server: no server-side
			// state to expire or clean up, and the browser still has it in memory.
			setSummary(
				await runImport({
					data: {
						html: await file.text(),
						useFolders: preview.folders.length > 0,
						excludedFolders: [...excluded],
					},
				}),
			);
			setPreview(null);
			// The board's loader data is now stale, so refresh it (see index.tsx).
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setBusy(false);
		}
	}

	// Back to the first step, forgetting the file.
	function reset() {
		setFile(null);
		setPreview(null);
		setExcluded(new Set());
		setError("");
	}

	if (preview) {
		return (
			<ReviewStep
				fileName={file?.name ?? ""}
				preview={preview}
				excluded={excluded}
				onExcludedChange={setExcluded}
				busy={busy}
				error={error}
				onImport={handleImport}
				onCancel={reset}
			/>
		);
	}

	return (
		<div className="mx-auto flex w-full max-w-xl flex-col gap-6">
			<header className="flex flex-col gap-1.5">
				<h1 className="font-display text-3xl font-black tracking-tight">
					Import bookmarks
				</h1>
				<p className="text-sm text-muted-foreground">
					Bring in the bookmarks you already have from your browser. Nothing is
					saved until you review it.
				</p>
			</header>

			<div className="card-surface">
				{/* A <label>, so clicking it opens the file picker. The input is
				    `sr-only` (still keyboard reachable), so the label draws its focus
				    ring. */}
				<label className="card-media group flex cursor-pointer flex-col items-center text-center has-focus-visible:ring-2 has-focus-visible:ring-ring">
					<span className="flex w-full items-center justify-center rounded-[19px] bg-butter-soft py-10 transition-[filter] group-hover:brightness-95">
						<FolderSticker className="size-20 -rotate-6" />
					</span>
					<span className="max-w-full truncate px-3 pt-4 text-base font-semibold tracking-tight">
						{file?.name ?? "Choose your bookmarks file"}
					</span>
					<span className="px-3 pt-1 text-sm text-muted-foreground">
						An HTML file from Chrome, Firefox, Edge or Safari.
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
				<div className="flex flex-wrap items-center justify-end gap-3 px-2 pt-4 pb-1.5">
					{error && (
						<p
							role="alert"
							className="mr-auto text-sm font-medium text-destructive"
						>
							{error}
						</p>
					)}
					<Button
						type="button"
						onClick={handleReview}
						disabled={!file || busy}
						className="h-11 px-5"
					>
						{busy ? "Reading file..." : "Review"}
					</Button>
				</div>
			</div>

			{summary && <ImportSummary summary={summary} />}

			<ol
				aria-label="How to export"
				className="flex flex-col gap-2 text-sm text-muted-foreground"
			>
				{[
					"Open your browser's bookmark manager.",
					'Choose "Export bookmarks" from its menu.',
					"Save the HTML file, then pick it above.",
				].map((step, index) => (
					<li key={step} className="flex items-center gap-3">
						<span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
							{index + 1}
						</span>
						{step}
					</li>
				))}
			</ol>
		</div>
	);
}

const fmt = (n: number) => n.toLocaleString("en-US");

// Step 2: what the file contains, before anything is saved. One row per folder
// with a checkbox that decides whether it becomes a collection.
function ReviewStep({
	fileName,
	preview,
	excluded,
	onExcludedChange,
	busy,
	error,
	onImport,
	onCancel,
}: {
	fileName: string;
	preview: Preview;
	excluded: Set<string>;
	onExcludedChange: (next: Set<string>) => void;
	busy: boolean;
	error: string;
	onImport: () => void;
	onCancel: () => void;
}) {
	const kept = preview.folders.filter((f) => !excluded.has(f.name));
	const inCollections = kept.reduce((sum, f) => sum + f.fresh, 0);
	const withoutCollection = preview.fresh - inCollections;

	function toggle(name: string) {
		// React compares state by identity, so a changed Set must be a new Set.
		const next = new Set(excluded);
		if (next.has(name)) next.delete(name);
		else next.add(name);
		onExcludedChange(next);
	}

	// Full class names are written out (never built from pieces) because
	// Tailwind only generates classes it can find as whole strings in the source.
	const counts = [
		{
			label: "Found",
			value: preview.found,
			note: "links in the file",
			tone: "bg-brand-soft text-brand",
		},
		{
			label: "New",
			value: preview.fresh,
			note: "will be saved",
			tone: "bg-mint-soft text-mint",
		},
		{
			label: "Duplicates",
			value: preview.duplicates,
			note: "already saved or repeated",
			tone: "bg-butter-soft text-butter",
		},
		{
			label: "Skipped",
			value: preview.invalid,
			note: "not web links",
			tone: "bg-muted text-muted-foreground",
		},
	];

	return (
		<div className="flex flex-col gap-8">
			<header className="flex flex-wrap items-end justify-between gap-4">
				<div className="flex flex-col gap-1.5">
					<h1 className="font-display text-3xl font-black tracking-tight">
						Review your import
					</h1>
					<p className="text-sm text-muted-foreground">
						{fileName} · nothing is saved until you confirm.
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					onClick={onCancel}
					disabled={busy}
					className="h-11 px-5"
				>
					Choose another file
				</Button>
			</header>

			<dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
				{counts.map((c) => (
					<div key={c.label} className="card-surface flex flex-col gap-1 p-4">
						<dt
							className={`w-fit rounded-full px-2.5 py-0.5 text-xs font-semibold ${c.tone}`}
						>
							{c.label}
						</dt>
						<dd className="text-4xl font-semibold tracking-tight">
							{fmt(c.value)}
						</dd>
						<dd className="text-sm text-muted-foreground">{c.note}</dd>
					</div>
				))}
			</dl>

			{preview.folders.length > 0 && (
				<section className="flex flex-col gap-3">
					<div className="flex flex-wrap items-baseline justify-between gap-2">
						<h2 className="text-xl font-semibold tracking-tight">
							Collections from folders
						</h2>
						<p className="text-sm text-muted-foreground">
							Untick a folder to save its links without a collection.
						</p>
					</div>
					{/* Big exports can have hundreds of folders, so the list scrolls in
					    its own box instead of pushing the confirm bar off screen. */}
					<ul className="card-surface max-h-96 divide-y overflow-y-auto">
						{preview.folders.map((f) => (
							<li key={f.name}>
								<label className="flex cursor-pointer items-center gap-3 px-3 py-4 text-sm sm:gap-4 sm:px-5">
									<input
										type="checkbox"
										checked={!excluded.has(f.name)}
										onChange={() => toggle(f.name)}
										className="size-5 shrink-0 accent-brand"
									/>
									<span className="min-w-0 grow truncate font-semibold">
										{f.name}
									</span>
									{/* Fixed widths make every row's numbers line up in columns. */}
									<span className="w-14 shrink-0 text-right tabular-nums sm:w-24">
										{fmt(f.fresh)} new
									</span>
									<span className="hidden w-36 shrink-0 text-right text-muted-foreground tabular-nums sm:block">
										{fmt(f.alreadySaved)} already saved
									</span>
									<span
										className={`w-16 shrink-0 rounded-full px-2.5 py-0.5 text-center text-xs font-semibold ${f.exists ? "bg-muted text-muted-foreground" : "bg-mint-soft text-mint"}`}
									>
										{f.exists ? "Exists" : "New"}
									</span>
								</label>
							</li>
						))}
					</ul>
				</section>
			)}

			<div className="card-surface flex flex-wrap items-center justify-between gap-4 p-4">
				<div className="flex max-w-2xl flex-col gap-0.5">
					<p className="text-base font-semibold">
						Ready to save {fmt(preview.fresh)} bookmarks
					</p>
					<p className="text-sm text-muted-foreground">
						{kept.length > 0 &&
							`${fmt(inCollections)} go into ${kept.length} ${kept.length === 1 ? "collection" : "collections"}${withoutCollection > 0 ? `, ${fmt(withoutCollection)} ${withoutCollection === 1 ? "is" : "are"} saved without one` : ""}. `}
						{fmt(preview.duplicates)} duplicates and {fmt(preview.invalid)}{" "}
						non-web links are skipped.
					</p>
					{error && (
						<p
							role="alert"
							className="pt-1 text-sm font-medium text-destructive"
						>
							{error}
						</p>
					)}
				</div>
				<div className="flex items-center gap-2">
					<Button
						type="button"
						variant="ghost"
						onClick={onCancel}
						disabled={busy}
						className="h-11 px-4"
					>
						Cancel
					</Button>
					<Button
						type="button"
						className="h-11 px-5"
						onClick={onImport}
						disabled={busy || preview.fresh === 0}
					>
						{busy ? "Importing..." : `Import ${fmt(preview.fresh)} bookmarks`}
					</Button>
				</div>
			</div>
		</div>
	);
}

// What the import did, in plain numbers. Nothing is hidden: skipped links are
// counted too, so a smaller board than the file isn't a mystery.
function ImportSummary({ summary }: { summary: Summary }) {
	return (
		// <output> has an implicit "status" role, so screen readers announce it.
		<output className="flex flex-col gap-1 rounded-[26px] bg-mint-soft p-5 text-sm">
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
