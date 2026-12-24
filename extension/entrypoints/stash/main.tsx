// "Stash tabs": every tab of this window as a list, sorted into collections,
// reviewed, then saved and closed. A page of its own rather than the popup,
// which is too small for thirty tabs.
import { type ReactNode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import "../../assets/styles.css";
import {
	FolderSticker,
	GemSticker,
	HomeSticker,
} from "../../components/stickers";
import { Button } from "../../components/ui/button";
import {
	type Collection,
	cacheCollections,
	createCollection,
	fetchCollections,
	getConfig,
	planStash,
	saveBookmark,
} from "../../lib/api";
import { runStash, type StashItem, type StashResult } from "../../lib/stash";
import { applySystemTheme } from "../../lib/theme";

// The server refuses longer lists.
const MAX_TABS = 150;
// Not a name anyone can type: names are trimmed.
const MOVE_ALL = " move";

type Row = StashItem & { icon?: string; checked: boolean };

type Phase =
	| { name: "loading" }
	| { name: "setup" }
	| { name: "permission" }
	| { name: "empty" }
	| { name: "error"; message: string }
	| { name: "review" }
	| { name: "saving"; done: number; total: number }
	| { name: "done"; result: StashResult };

function domainOf(url: string) {
	return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : url;
}

// This window's ordinary web tabs. Pinned ones are pinned to stay, and Trove's
// own are where the links are going.
async function readTabs(baseUrl: string): Promise<Row[]> {
	const tabs = await browser.tabs.query({ currentWindow: true });
	const rows = new Map<string, Row>();
	for (const tab of tabs) {
		const url = tab.url ?? "";
		// `hidden` is Firefox's own, for tabs tucked out of the tab strip.
		const hidden = (tab as { hidden?: boolean }).hidden;
		if (tab.id === undefined || tab.pinned || hidden) continue;
		if (!/^https?:/i.test(url) || url.startsWith(`${baseUrl}/`)) continue;
		const row = rows.get(url);
		if (row) row.tabIds.push(tab.id);
		else {
			rows.set(url, {
				url,
				tabIds: [tab.id],
				title: tab.title || url,
				icon: tab.favIconUrl,
				collection: "",
				alreadySaved: false,
				checked: true,
			});
		}
	}
	return [...rows.values()];
}

function Stash() {
	const [phase, setPhase] = useState<Phase>({ name: "loading" });
	const [rows, setRows] = useState<Row[]>([]);
	const [collections, setCollections] = useState<Collection[]>([]);
	const [suggested, setSuggested] = useState(true);
	const [left, setLeft] = useState(0);
	const [close, setClose] = useState(true);

	async function load() {
		setPhase({ name: "loading" });
		const config = await getConfig();
		if (!config.token) return setPhase({ name: "setup" });
		if (!(await browser.permissions.contains({ permissions: ["tabs"] }))) {
			return setPhase({ name: "permission" });
		}

		const all = await readTabs(config.baseUrl);
		const shown = all.slice(0, MAX_TABS);
		if (shown.length === 0) return setPhase({ name: "empty" });

		const plan = await planStash(
			config.baseUrl,
			config.token,
			shown.map(({ url, title }) => ({ url, title })),
		);
		if (!plan.ok) return setPhase({ name: "error", message: plan.error });

		setCollections(plan.data.collections);
		setSuggested(plan.data.suggested);
		setLeft(all.length - shown.length);
		setRows(
			shown.flatMap((row, i) => {
				const answer = plan.data.tabs[i];
				if (!answer?.savable) return [];
				return [
					{
						...row,
						alreadySaved: answer.saved,
						collection: answer.collection ?? "",
					},
				];
			}),
		);
		setPhase({ name: "review" });
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: once, on opening
	useEffect(() => {
		void load();
	}, []);

	async function stash() {
		const config = await getConfig();
		const chosen = rows.filter((row) => row.checked);
		const total = chosen.filter((row) => !row.alreadySaved).length;
		setPhase({ name: "saving", done: 0, total });

		let known = collections;
		const find = (name: string) =>
			known.find((c) => c.name.toLowerCase() === name.toLowerCase());

		const result = await runStash(
			chosen,
			close,
			{
				async collectionId(name) {
					const existing = find(name);
					if (existing) return existing.id;
					const made = await createCollection(
						config.baseUrl,
						config.token,
						name,
					);
					if (made.ok) {
						known = [...known, made.data.collection];
						return made.data.collection.id;
					}
					// Someone made it since the list was fetched.
					if (made.status === 409) {
						const fresh = await fetchCollections(config.baseUrl, config.token);
						if (fresh.ok) known = fresh.data.collections;
						const match = find(name);
						if (match) return match.id;
					}
					throw new Error(made.error);
				},
				save: (url, id) =>
					saveBookmark(config.baseUrl, config.token, url, id, true),
				tabUrl: async (id) =>
					(await browser.tabs.get(id).catch(() => undefined))?.url,
				closeTab: (id) => browser.tabs.remove(id),
			},
			(done) => setPhase({ name: "saving", done, total }),
		);
		await cacheCollections(known);
		setPhase({ name: "done", result });
	}

	const update = (urls: string[], change: Partial<Row>) =>
		setRows((list) =>
			list.map((row) =>
				urls.includes(row.url) ? { ...row, ...change } : row,
			),
		);

	const fresh = rows.filter((row) => !row.alreadySaved);
	const old = rows.filter((row) => row.alreadySaved);
	const chosen = rows.filter((row) => row.checked);
	const toSave = chosen.filter((row) => !row.alreadySaved).length;
	const toClose = close
		? chosen.reduce((sum, row) => sum + row.tabIds.length, 0)
		: 0;

	// Names the list can move a tab to: what exists, then what was proposed.
	const existing = collections.map((c) => c.name);
	const proposed = [...new Set(fresh.map((row) => row.collection))].filter(
		(name) => name && !existing.includes(name),
	);
	const options = (
		<>
			<option value="">No collection</option>
			{existing.map((name) => (
				<option key={name} value={name}>
					{name}
				</option>
			))}
			{proposed.map((name) => (
				<option key={name} value={name}>
					{name} (new)
				</option>
			))}
		</>
	);
	// New folders first, since they most need a look; "No collection" last.
	const groups = [...proposed, ...existing, ""]
		.map((name) => ({
			name,
			rows: fresh.filter((row) => row.collection === name),
		}))
		.filter((group) => group.rows.length > 0);

	return (
		<main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-5 py-8">
			<header className="flex items-center gap-3">
				<img
					className="size-12 shrink-0 -rotate-8"
					src="/trove-mark.svg"
					alt=""
					width={48}
					height={48}
				/>
				<h1 className="font-display text-3xl font-black tracking-tight">
					{phase.name === "review"
						? `Stash ${rows.length} tab${rows.length === 1 ? "" : "s"}`
						: "Stash tabs"}
				</h1>
			</header>

			{phase.name === "loading" && (
				<Message title="Looking over your tabs…">
					Sorting them can take a few seconds.
				</Message>
			)}

			{phase.name === "setup" && (
				<Message title="Let's connect first">
					<Button
						type="button"
						className="h-11 font-bold"
						onClick={() => void browser.runtime.openOptionsPage()}
					>
						Set it up
					</Button>
				</Message>
			)}

			{phase.name === "permission" && (
				<Message title="Trove needs to see your tabs">
					<p>
						Your browser will ask once. It is used only on this page, to list
						this window's tabs.
					</p>
					<Button
						type="button"
						className="h-11 font-bold"
						// Asked straight from the click: browsers refuse it otherwise.
						onClick={() =>
							void browser.permissions
								.request({ permissions: ["tabs"] })
								.then((granted) => {
									if (granted) void load();
								})
						}
					>
						Allow
					</Button>
				</Message>
			)}

			{phase.name === "empty" && (
				<Message title="Nothing to stash">
					This window has no web pages apart from pinned tabs and Trove.
				</Message>
			)}

			{phase.name === "error" && (
				<Message title="That didn't work">
					<p role="alert">{phase.message}</p>
					<Button
						type="button"
						className="h-11 font-bold"
						onClick={() => void load()}
					>
						Try again
					</Button>
				</Message>
			)}

			{phase.name === "saving" && (
				<Message title={`Saving ${phase.done} of ${phase.total}`}>
					<progress
						className="w-full accent-brand"
						max={phase.total || 1}
						value={phase.done}
					/>
					<p>Keep this page open.</p>
				</Message>
			)}

			{phase.name === "done" && (
				<Message
					title={
						phase.result.failed.length ? "Mostly tucked away" : "Tucked away!"
					}
				>
					<p role="status">
						Saved {phase.result.saved}, closed {phase.result.closed}.
					</p>
					{phase.result.failed.length > 0 && (
						<>
							<p className="font-semibold text-destructive">
								{phase.result.failed.length} left open:
							</p>
							<ul className="flex w-full flex-col gap-1 text-left">
								{phase.result.failed.map((failure, i) => (
									// Two tabs can share a title, and the list never changes.
									// biome-ignore lint/suspicious/noArrayIndexKey: see above
									<li key={i}>
										<b>{failure.title}</b>: {failure.error}
									</li>
								))}
							</ul>
						</>
					)}
				</Message>
			)}

			{phase.name === "review" && (
				<>
					{!suggested && (
						<p role="status" className="text-sm text-muted-foreground">
							No suggestions this time. Pick collections yourself, or save as
							they are.
						</p>
					)}
					{left > 0 && (
						<p className="text-sm text-muted-foreground">
							Showing the first {MAX_TABS}. Stash again for the other {left}.
						</p>
					)}

					{groups.map((group) => {
						const folder = collections.find((c) => c.name === group.name);
						const label = group.name || "No collection";
						return (
							<section
								key={group.name}
								className="rounded-[19px] bg-card p-3 shadow-sm ring-1 ring-border"
							>
								<div className="mb-1 flex items-center gap-2">
									{group.name ? (
										<FolderSticker
											color={folder?.color}
											tone={folder?.id ?? proposed.indexOf(group.name)}
											className="size-8 shrink-0"
										/>
									) : (
										<HomeSticker className="size-8 shrink-0" />
									)}
									<h2 className="min-w-0 truncate font-display text-lg font-black">
										{label}
									</h2>
									{proposed.includes(group.name) && (
										<span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold">
											NEW
										</span>
									)}
									<span className="text-xs text-muted-foreground">
										{group.rows.length}
									</span>
									{group.rows.length > 1 && (
										<Picker
											label={`Move everything in ${label}`}
											// Rests on the prompt: it is an action, not a setting.
											value={MOVE_ALL}
											onChange={(collection) =>
												update(
													group.rows.map((row) => row.url),
													{ collection },
												)
											}
											className="ml-auto"
										>
											<option value={MOVE_ALL} disabled>
												Move all to…
											</option>
											{options}
										</Picker>
									)}
								</div>
								<ul>
									{group.rows.map((row) => (
										<TabRow key={row.url} row={row} onChange={update}>
											<Picker
												label={`Collection for ${row.title}`}
												value={row.collection}
												onChange={(collection) =>
													update([row.url], { collection })
												}
											>
												{options}
											</Picker>
										</TabRow>
									))}
								</ul>
							</section>
						);
					})}

					{old.length > 0 && (
						<details className="rounded-[19px] bg-card p-3 ring-1 ring-border">
							<summary className="cursor-pointer text-sm font-semibold">
								<GemSticker className="mr-2 inline size-6 align-middle" />
								Already in Trove ({old.length}), nothing new to save
							</summary>
							<ul className="mt-1">
								{old.map((row) => (
									<TabRow key={row.url} row={row} onChange={update} />
								))}
							</ul>
						</details>
					)}

					<div className="sticky bottom-0 flex flex-wrap items-center gap-3 bg-background py-3">
						<label className="flex items-center gap-2 text-sm font-semibold">
							<input
								type="checkbox"
								className="size-4 accent-brand"
								checked={close}
								onChange={(e) => setClose(e.target.checked)}
							/>
							Close tabs after saving
						</label>
						<Button
							type="button"
							className="ml-auto h-12 px-6 font-bold"
							disabled={toSave === 0 && toClose === 0}
							onClick={() => void stash()}
						>
							{toSave === 0
								? `Close ${toClose}`
								: close
									? `Save ${toSave} & close ${toClose}`
									: `Save ${toSave}`}
						</Button>
					</div>
				</>
			)}
		</main>
	);
}

function TabRow({
	row,
	onChange,
	children,
}: {
	row: Row;
	onChange: (urls: string[], change: Partial<Row>) => void;
	children?: ReactNode;
}) {
	return (
		<li className="flex items-center gap-2.5 py-1.5">
			<input
				type="checkbox"
				aria-label={`Include ${row.title}`}
				className="size-4 shrink-0 accent-brand"
				checked={row.checked}
				onChange={(e) => onChange([row.url], { checked: e.target.checked })}
			/>
			{row.icon ? (
				<img className="size-5 shrink-0 rounded" src={row.icon} alt="" />
			) : (
				<span className="size-5 shrink-0 rounded bg-muted" />
			)}
			<div className="min-w-0 flex-1">
				<p className="truncate text-sm font-semibold" title={row.title}>
					{row.title}
				</p>
				<p className="truncate text-xs text-muted-foreground" title={row.url}>
					{domainOf(row.url)}
					{row.tabIds.length > 1 && ` · open ${row.tabIds.length} times`}
				</p>
			</div>
			{children}
		</li>
	);
}

// The browser's own select: a long list of folders needs no more than that.
function Picker({
	label,
	value,
	onChange,
	className = "",
	children,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
	className?: string;
	children: ReactNode;
}) {
	return (
		<select
			aria-label={label}
			value={value}
			onChange={(e) => onChange(e.target.value)}
			className={`h-9 w-36 shrink-0 rounded-full bg-muted px-3 text-xs font-semibold outline-hidden focus-visible:ring-3 focus-visible:ring-ring ${className}`}
		>
			{children}
		</select>
	);
}

function Message({ title, children }: { title: string; children?: ReactNode }) {
	return (
		<section className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
			<h2 className="font-display text-2xl font-black tracking-tight text-foreground">
				{title}
			</h2>
			{children}
		</section>
	);
}

applySystemTheme();
createRoot(document.getElementById("root")!).render(<Stash />);
