// "Stash tabs": every tab of this window as a list, sorted into collections,
// reviewed, then saved and closed. A page of its own rather than the popup,
// which is too small for thirty tabs.
import { type ReactNode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import "../../assets/styles.css";
import { folderFront } from "../../components/stickers";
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
import { runStash, type StashResult } from "../../lib/stash";
import { applySystemTheme } from "../../lib/theme";
import { Desk, type Folder, flyToFolders, NONE_COLOR, type Row } from "./desk";

// The server refuses longer lists.
const MAX_TABS = 150;

type Phase =
	| { name: "loading" }
	| { name: "setup" }
	| { name: "permission" }
	| { name: "empty" }
	| { name: "error"; message: string }
	| { name: "review" }
	| { name: "saving"; done: number; total: number }
	// The cards are on their way; the desk stays up until they land.
	| { name: "flying" }
	| { name: "done"; result: StashResult };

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
	// Folder order is fixed on loading, so their number keys never move.
	const [order, setOrder] = useState<string[]>([]);
	const [aiError, setAiError] = useState<string | null>(null);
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

		const tabs = shown.flatMap((row, i) => {
			const answer = plan.data.tabs[i];
			if (!answer?.savable) return [];
			return [
				{
					...row,
					alreadySaved: answer.saved,
					collection: answer.collection ?? "",
				},
			];
		});
		const existing = plan.data.collections.map((c) => c.name);
		const proposed = [...new Set(tabs.map((row) => row.collection))].filter(
			(name) => name && !existing.includes(name),
		);
		const used = (name: string) =>
			tabs.filter((row) => !row.alreadySaved && row.collection === name).length;
		// Proposed first, since they most need a look; then the busiest.
		setOrder([...proposed, ...existing.sort((a, b) => used(b) - used(a))]);
		setCollections(plan.data.collections);
		setAiError(
			plan.data.aiError ??
				(plan.data.suggested ? null : "No AI suggestions this time."),
		);
		setLeft(all.length - shown.length);
		// Unsorted first, then by folder, so like sits with like.
		const rank = (name: string) => (name ? proposed.indexOf(name) + 1 : -1);
		setRows(
			tabs.sort(
				(a, b) =>
					rank(a.collection) - rank(b.collection) ||
					a.collection.localeCompare(b.collection),
			),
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
		setPhase({ name: "flying" });
		await flyToFolders(rows);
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

	const folders: Folder[] = [
		...order.map((name) => {
			const found = collections.find((c) => c.name === name);
			return {
				name,
				// A folder not made yet has no id, so its name picks the colour.
				color: folderFront(
					found?.color,
					found?.id ?? [...name].reduce((n, c) => n + c.charCodeAt(0), 0),
				),
				isNew: !found,
			};
		}),
		{ name: "", color: NONE_COLOR, isNew: false },
	];

	const newFolder = (name: string) => {
		const match = order.find((n) => n.toLowerCase() === name.toLowerCase());
		if (match) return match;
		// In front, where it can be seen.
		setOrder([name, ...order]);
		return name;
	};

	const desk = phase.name === "review" || phase.name === "flying";
	const notice = [
		aiError && `${aiError} Sites you have filed before are still sorted.`,
		left > 0 &&
			`Showing the first ${MAX_TABS}. Stash again for the other ${left}.`,
	].filter((line) => typeof line === "string");

	return (
		<main
			className={`mx-auto flex w-full flex-col gap-4 px-5 py-6 ${desk ? "max-w-5xl" : "max-w-2xl"}`}
		>
			<header className="flex items-center gap-3">
				<img
					className="size-12 shrink-0 -rotate-8"
					src="/trove-mark.svg"
					alt=""
					width={48}
					height={48}
				/>
				<h1 className="font-display text-3xl font-black tracking-tight">
					{desk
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
					{phase.result.failed.length === 0 && (
							<ul className="flex flex-wrap justify-center gap-2">
								{folders.map((folder) => {
									const count = rows.filter(
										(row) =>
											row.checked &&
											!row.alreadySaved &&
											row.collection === folder.name,
									).length;
									return count ? (
										<li
											key={folder.name}
											style={{ backgroundColor: folder.color }}
											className="rounded-tl-md rounded-tr-2xl rounded-b-2xl px-4 py-2 font-bold text-[#17130f]"
										>
											{folder.name || "No collection"} +{count}
										</li>
									) : null;
								})}
							</ul>
						)}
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

			{desk && (
				<Desk
					rows={rows}
					folders={folders}
					close={close}
					notice={notice}
					onClose={setClose}
					onChange={update}
					onNewFolder={newFolder}
					onStash={() => void stash()}
				/>
			)}
		</main>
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
