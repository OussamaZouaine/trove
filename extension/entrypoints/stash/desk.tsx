// The sorting desk: the tabs as cards, the collections as folders beside them.
// Pick cards, then click a folder, press its number or drag them in.
import {
	type DragEvent,
	type MouseEvent,
	type ReactNode,
	useEffect,
	useState,
} from "react";
import { folderFront, GemSticker } from "../../components/stickers";
import { Button } from "../../components/ui/button";
import type { StashItem } from "../../lib/stash";

export type Row = StashItem & { icon?: string; checked: boolean };

export type Folder = {
	/** "" is "No collection". */
	name: string;
	color: string;
	isNew: boolean;
};

export const NONE_COLOR = "#d9d6cf";

function domainOf(url: string) {
	return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : url;
}

export function Desk({
	rows,
	folders,
	close,
	notice,
	onClose,
	onChange,
	onNewFolder,
	onStash,
}: {
	rows: Row[];
	folders: Folder[];
	close: boolean;
	notice: string[];
	onClose: (close: boolean) => void;
	onChange: (urls: string[], change: Partial<Row>) => void;
	/** Returns the folder's name, which may be an existing one. */
	onNewFolder: (name: string) => string;
	onStash: () => void;
}) {
	const [picked, setPicked] = useState<Set<string>>(new Set());
	const [anchor, setAnchor] = useState("");
	const [query, setQuery] = useState("");
	// The folder whose tabs are being looked at, or null for all of them.
	const [only, setOnly] = useState<string | null>(null);
	const [over, setOver] = useState<string | null>(null);
	const [naming, setNaming] = useState(false);

	const fresh = rows.filter((row) => !row.alreadySaved);
	const old = rows.filter((row) => row.alreadySaved);
	const needle = query.trim().toLowerCase();
	const shown = fresh.filter(
		(row) =>
			(only === null || (row.checked && row.collection === only)) &&
			(!needle || `${row.title} ${row.url}`.toLowerCase().includes(needle)),
	);
	const chosen = rows.filter((row) => row.checked);
	const toSave = chosen.filter((row) => !row.alreadySaved).length;
	const toClose = close
		? chosen.reduce((sum, row) => sum + row.tabIds.length, 0)
		: 0;

	const move = (urls: string[], collection: string) => {
		if (urls.length === 0) return;
		onChange(urls, { collection, checked: true });
		setPicked(new Set());
	};

	const pick = (url: string, event: MouseEvent) => {
		const next = new Set(picked);
		const urls = shown.map((row) => row.url);
		const from = urls.indexOf(anchor);
		if (event.shiftKey && from >= 0) {
			const to = urls.indexOf(url);
			for (const u of urls.slice(Math.min(from, to), Math.max(from, to) + 1)) {
				next.add(u);
			}
		} else if (!next.delete(url)) {
			next.add(url);
		}
		setAnchor(url);
		setPicked(next);
	};

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement;
			if (target.matches("input:not([type=checkbox]), textarea")) return;
			if (event.key === "Escape") setPicked(new Set());
			else if ((event.ctrlKey || event.metaKey) && event.key === "a") {
				event.preventDefault();
				setPicked(new Set(shown.map((row) => row.url)));
			} else if (!event.ctrlKey && !event.metaKey && !event.altKey) {
				// 0 is "No collection", which sits last.
				const folder =
					event.key === "0"
						? folders.at(-1)
						: /^[1-9]$/.test(event.key)
							? folders.slice(0, -1)[Number(event.key) - 1]
							: undefined;
				if (folder) move([...picked], folder.name);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	const drag = (url: string, event: DragEvent) => {
		const urls = picked.has(url) ? [...picked] : [url];
		// Firefox starts no drag without data.
		event.dataTransfer.setData("text/plain", JSON.stringify(urls));
		event.dataTransfer.effectAllowed = "move";
	};
	const drop = (folder: string, event: DragEvent) => {
		event.preventDefault();
		setOver(null);
		try {
			const urls: unknown = JSON.parse(
				event.dataTransfer.getData("text/plain"),
			);
			if (Array.isArray(urls)) {
				move(
					urls.filter((url) => fresh.some((row) => row.url === url)),
					folder,
				);
			}
		} catch {
			// Something other than our cards was dropped here.
		}
	};

	const colorOf = (name: string) =>
		folders.find((folder) => folder.name === name)?.color ?? NONE_COLOR;

	return (
		<>
			<input
				type="search"
				value={query}
				onChange={(e) => setQuery(e.target.value)}
				placeholder="Filter by title or site"
				aria-label="Filter tabs"
				className="h-11 w-full rounded-full bg-card px-4 text-sm ring-1 ring-border outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
			/>
			{notice.map((line) => (
				<p key={line} role="status" className="text-sm text-muted-foreground">
					{line}
				</p>
			))}

			<div className="flex flex-col gap-4 md:flex-row-reverse md:items-start">
				<nav
					aria-label="Collections"
					className="sticky top-0 z-10 flex max-h-44 flex-wrap gap-2 overflow-y-auto bg-background py-2 md:top-2 md:max-h-[75vh] md:w-60 md:shrink-0 md:flex-col md:flex-nowrap md:py-0"
				>
					{folders.map((folder, i) => {
						const count = fresh.filter(
							(row) => row.checked && row.collection === folder.name,
						).length;
						const key = folder.name === "" ? 0 : i < 9 ? i + 1 : null;
						return (
							<button
								key={folder.name}
								type="button"
								data-folder={folder.name}
								aria-pressed={only === folder.name}
								onClick={() => {
									if (picked.size) move([...picked], folder.name);
									else setOnly(only === folder.name ? null : folder.name);
								}}
								onDragOver={(e) => {
									e.preventDefault();
									setOver(folder.name);
								}}
								onDragLeave={() => setOver(null)}
								onDrop={(e) => drop(folder.name, e)}
								style={{ backgroundColor: folder.color }}
								// Dark text on purpose: the folder colours are light in
								// both themes.
								className={`flex shrink-0 items-center gap-2 rounded-tl-md rounded-tr-2xl rounded-b-2xl px-3 py-2.5 text-left text-sm font-bold text-[#17130f] transition-transform outline-hidden focus-visible:ring-3 focus-visible:ring-ring ${over === folder.name ? "scale-105" : ""} ${only === folder.name ? "ring-3 ring-foreground" : ""} ${picked.size ? "hover:-translate-y-0.5" : ""}`}
							>
								<span className="min-w-0 max-w-40 truncate">
									{folder.name || "No collection"}
								</span>
								{folder.isNew && (
									<span className="rounded-full bg-white/70 px-1.5 text-[10px]">
										NEW
									</span>
								)}
								<span className="opacity-70">{count}</span>
								{key !== null && (
									<kbd className="ml-auto rounded-md bg-white/60 px-1.5 text-xs">
										{key}
									</kbd>
								)}
							</button>
						);
					})}
					{naming ? (
						<form
							onSubmit={(e) => {
								e.preventDefault();
								const name = new FormData(e.currentTarget).get("name");
								const trimmed = String(name ?? "").trim();
								setNaming(false);
								if (trimmed) move([...picked], onNewFolder(trimmed));
							}}
						>
							<input
								name="name"
								// biome-ignore lint/a11y/noAutofocus: opened by the button
								autoFocus
								maxLength={60}
								aria-label="New folder name"
								placeholder="Name, then Enter"
								onKeyDown={(e) => e.key === "Escape" && setNaming(false)}
								className="w-full rounded-2xl bg-card px-3 py-2.5 text-sm ring-2 ring-ring outline-hidden"
							/>
						</form>
					) : (
						<button
							type="button"
							onClick={() => setNaming(true)}
							className="shrink-0 rounded-2xl border-2 border-dashed border-border px-3 py-2 text-left text-sm font-bold outline-hidden hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring"
						>
							+ New folder
						</button>
					)}
				</nav>

				<div className="min-w-0 flex-1">
					{only !== null && (
						<button
							type="button"
							className="mb-2 text-sm font-semibold underline"
							onClick={() => setOnly(null)}
						>
							Show every tab
						</button>
					)}
					<ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2.5">
						{shown.map((row) => {
							const selected = picked.has(row.url);
							const site = domainOf(row.url);
							return (
								<li
									key={row.url}
									data-url={row.url}
									draggable={row.checked}
									onDragStart={(e) => drag(row.url, e)}
									className={`relative flex flex-col rounded-2xl bg-card ring-1 transition-transform ${selected ? "-rotate-1 ring-3 ring-brand" : "ring-border"} ${row.checked ? "" : "opacity-50"}`}
								>
									<button
										type="button"
										aria-pressed={selected}
										disabled={!row.checked}
										onClick={(e) => pick(row.url, e)}
										className="flex flex-1 flex-col items-start gap-2 rounded-2xl p-3 pb-1 text-left outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
									>
										<Icon src={row.icon} letter={site} />
										<span
											className="line-clamp-2 w-full text-sm font-semibold wrap-anywhere"
											title={row.title}
										>
											{row.title}
										</span>
									</button>
									<div className="flex flex-col items-start gap-2 px-3 pb-3">
										<button
											type="button"
											title={`Select every tab from ${site}`}
											onClick={() =>
												setPicked(
													new Set(
														shown
															.filter(
																(r) => r.checked && domainOf(r.url) === site,
															)
															.map((r) => r.url),
													),
												)
											}
											className="max-w-full truncate text-xs text-muted-foreground hover:underline"
										>
											{site}
											{row.tabIds.length > 1 && ` · ×${row.tabIds.length}`}
										</button>
										{row.checked ? (
											<span
												className="max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-bold text-[#17130f]"
												style={{ backgroundColor: colorOf(row.collection) }}
											>
												{row.collection || "Unsorted"}
											</span>
										) : (
											<span className="text-[11px] font-bold">Staying open</span>
										)}
									</div>
									<button
										type="button"
										aria-label={`${row.checked ? "Leave open" : "Include"} ${row.title}`}
										title={
											row.checked ? "Leave this tab open, unsaved" : "Include"
										}
										onClick={() => {
											onChange([row.url], { checked: !row.checked });
											const next = new Set(picked);
											next.delete(row.url);
											setPicked(next);
										}}
										className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-muted text-sm font-bold outline-hidden hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring"
									>
										{row.checked ? "✕" : "+"}
									</button>
								</li>
							);
						})}
					</ul>
					{shown.length === 0 && fresh.length > 0 && (
						<p className="py-6 text-center text-sm text-muted-foreground">
							No tabs here.
						</p>
					)}

					{old.length > 0 && (
						<details className="mt-3 rounded-2xl bg-card p-3 ring-1 ring-border">
							<summary className="cursor-pointer text-sm font-semibold">
								<GemSticker className="mr-2 inline size-6 align-middle" />
								Already in Trove ({old.length}), nothing new to save
							</summary>
							<ul className="mt-1">
								{old.map((row) => (
									<li key={row.url} className="flex items-center gap-2.5 py-1">
										<input
											type="checkbox"
											aria-label={`Close ${row.title}`}
											className="size-4 shrink-0 accent-brand"
											checked={row.checked}
											onChange={(e) =>
												onChange([row.url], { checked: e.target.checked })
											}
										/>
										<Icon src={row.icon} letter={domainOf(row.url)} />
										<span className="truncate text-sm">{row.title}</span>
									</li>
								))}
							</ul>
						</details>
					)}
				</div>
			</div>

			<div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-border bg-background py-3">
				<p className="text-sm text-muted-foreground" aria-live="polite">
					{picked.size
						? `${picked.size} selected: click a folder or press its number`
						: "Click tabs to select them, or drag one into a folder"}
				</p>
				<span className="ml-auto flex flex-wrap items-center gap-3">
					<Choice onClick={() => setPicked(new Set(shown.map((r) => r.url)))}>
						Select all
					</Choice>
					{picked.size > 0 && (
						<Choice onClick={() => setPicked(new Set())}>Clear</Choice>
					)}
					<label className="flex items-center gap-2 text-sm font-semibold">
						<input
							type="checkbox"
							className="size-4 accent-brand"
							checked={close}
							onChange={(e) => onClose(e.target.checked)}
						/>
						Close tabs after saving
					</label>
					<Button
						type="button"
						className="h-12 px-6 font-bold"
						disabled={toSave === 0 && toClose === 0}
						onClick={() => {
							setOnly(null);
							setPicked(new Set());
							onStash();
						}}
					>
						{toSave === 0
							? `Close ${toClose}`
							: close
								? `Save ${toSave} & close ${toClose}`
								: `Save ${toSave}`}
					</Button>
				</span>
			</div>
		</>
	);
}

function Choice({
	onClick,
	children,
}: {
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="text-sm font-semibold underline"
		>
			{children}
		</button>
	);
}

function Icon({ src, letter }: { src?: string; letter: string }) {
	const [broken, setBroken] = useState(false);
	return src && !broken ? (
		<img
			className="size-6 shrink-0 rounded-md"
			src={src}
			alt=""
			onError={() => setBroken(true)}
		/>
	) : (
		<span
			aria-hidden="true"
			className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-xs font-black uppercase"
		>
			{letter[0]}
		</span>
	);
}

// The cards fly into their folders. Decoration only, so it is skipped for
// reduced motion and never waits more than a second.
export async function flyToFolders(rows: Row[]) {
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	const folders = [...document.querySelectorAll<HTMLElement>("[data-folder]")];
	const going = [...document.querySelectorAll<HTMLElement>("li[data-url]")]
		.filter((card) => {
			const { top, bottom } = card.getBoundingClientRect();
			return bottom > 0 && top < window.innerHeight;
		})
		.flatMap((card) => {
			const row = rows.find((r) => r.url === card.dataset.url);
			const folder = folders.find((f) => f.dataset.folder === row?.collection);
			return row?.checked && folder ? [{ card, folder }] : [];
		});
	const flights = going.map(({ card, folder }, i) => {
		const from = card.getBoundingClientRect();
		const to = folder.getBoundingClientRect();
		const x = to.x + to.width / 2 - (from.x + from.width / 2);
		const y = to.y + to.height / 2 - (from.y + from.height / 2);
		card.style.zIndex = "20";
		return card.animate(
			[
				{ translate: "0 0", scale: 1, opacity: 1 },
				{
					translate: `${x * 0.4}px ${y * 0.4 - 50}px`,
					scale: 0.7,
					rotate: "-8deg",
					opacity: 1,
					offset: 0.45,
				},
				{ translate: `${x}px ${y}px`, scale: 0.05, opacity: 0 },
			],
			{
				duration: 550,
				delay: Math.min(i * 45, 400),
				easing: "cubic-bezier(0.5, 0, 0.6, 1)",
				fill: "forwards",
			},
		).finished;
	});
	await Promise.race([
		Promise.allSettled(flights),
		new Promise((done) => setTimeout(done, 1000)),
	]);
}
