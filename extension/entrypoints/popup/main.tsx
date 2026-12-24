// Popup entry. WXT reads `entrypoints/popup/` as the toolbar popup, so the
// manifest's `action.default_popup` is generated from this folder.
//
// Built to get a page out of the way in one action: tap a collection (or press
// its number) and it is saved. Enter saves to the last one used, and adding
// Ctrl/Cmd also closes the tab, which is the point of Trove.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import "../../assets/styles.css";
import {
	CollectionPicker,
	filterCollections,
	NO_COLLECTION,
} from "../../components/collection-picker";
import {
	GearSticker,
	GemSticker,
	HomeSticker,
} from "../../components/stickers";
import { Button } from "../../components/ui/button";
import {
	type Collection,
	cacheCollections,
	createCollection,
	fetchCollections,
	getCachedCollections,
	getConfig,
	rememberCollection,
	saveBookmark,
} from "../../lib/api";
import { applySystemTheme } from "../../lib/theme";

type Phase =
	| "loading"
	| "setup"
	| "unsupported"
	| "main"
	| "saved"
	| "already";

type Page = { tabId?: number; url: string; title: string; icon?: string };

const TOKEN_REJECTED = "Token rejected. Open settings to fix it.";

// How long "Saved" stays before the popup closes itself. Pointing at it keeps
// it open, so there is time to press "Close this tab".
const DONE_MS = 2500;

function openOptions() {
	void browser.runtime.openOptionsPage();
}

async function openTrove() {
	const { baseUrl } = await getConfig();
	await browser.tabs.create({ url: baseUrl });
	window.close();
}

// The review list needs a whole page; the popup closes as it opens.
async function openStash() {
	await browser.tabs.create({ url: browser.runtime.getURL("/stash.html") });
	window.close();
}

function StashButton() {
	return (
		<Button
			type="button"
			variant="outline"
			className="h-11 w-full font-bold"
			onClick={() => void openStash()}
		>
			Stash all tabs…
		</Button>
	);
}

function domainOf(url: string) {
	return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : url;
}

// Removing a tab by id needs no extra permission.
async function closeTab(tabId: number | undefined) {
	if (tabId !== undefined) await browser.tabs.remove(tabId);
	window.close();
}

function Popup() {
	const [phase, setPhase] = useState<Phase>("loading");
	const [page, setPage] = useState<Page>({ url: "", title: "" });
	const [collections, setCollections] = useState<Collection[]>([]);
	const [lastId, setLastId] = useState("");
	const [query, setQuery] = useState("");
	const [savedIn, setSavedIn] = useState("");
	const [busy, setBusy] = useState(false);
	const [tokenRejected, setTokenRejected] = useState(false);
	const [error, setError] = useState("");
	// Creating waits for the first list: whichever answer came last would
	// otherwise overwrite the other.
	const [listLoading, setListLoading] = useState(true);
	const [hovered, setHovered] = useState(false);
	const saveRef = useRef<HTMLButtonElement>(null);
	// State lags a render behind, so a held number key could save twice.
	const saving = useRef(false);

	useEffect(() => {
		if (phase === "main") saveRef.current?.focus();
	}, [phase]);

	useEffect(() => {
		if ((phase !== "saved" && phase !== "already") || hovered) return;
		const timer = setTimeout(() => window.close(), DONE_MS);
		return () => clearTimeout(timer);
	}, [phase, hovered]);

	useEffect(() => {
		let cancelled = false;

		async function init() {
			const config = await getConfig();
			if (cancelled) return;

			if (!config.token) {
				setPhase("setup");
				return;
			}

			const [tab] = await browser.tabs.query({
				active: true,
				currentWindow: true,
			});
			const url = tab?.url ?? "";
			const cached = await getCachedCollections();
			if (cancelled) return;

			setPage({
				tabId: tab?.id,
				url,
				title: tab?.title || url,
				icon: tab?.favIconUrl,
			});
			if (!/^https?:/i.test(url)) {
				setPhase("unsupported");
				return;
			}

			// Only trust an id the list has: Enter can land before the refresh.
			const known = (list: Collection[]) =>
				list.some((c) => String(c.id) === config.collectionId)
					? config.collectionId
					: "";
			setCollections(cached);
			setLastId(known(cached));
			setPhase("main");

			const result = await fetchCollections(config.baseUrl, config.token);
			if (cancelled) return;

			if (!result.ok) {
				if (result.status === 401) {
					setTokenRejected(true);
					setError(TOKEN_REJECTED);
				} else {
					// Saving can still work even if this list failed.
					setError("Could not refresh collections.");
					setListLoading(false);
				}
				return;
			}

			const list = result.data.collections ?? [];
			setCollections(list);
			setLastId(known(list));
			setListLoading(false);
			await cacheCollections(list);
		}

		void init();
		return () => {
			cancelled = true;
		};
	}, []);

	async function save(
		id: string,
		thenClose: boolean,
		list: Collection[] = collections,
	) {
		if (saving.current || tokenRejected) return;
		saving.current = true;
		setBusy(true);
		setError("");

		const config = await getConfig();
		const result = await saveBookmark(
			config.baseUrl,
			config.token,
			page.url,
			id ? Number(id) : undefined,
		);

		// A duplicate is already safe in Trove, so closing its tab is fine too.
		if (result.ok || result.status === 409) {
			if (result.ok) await rememberCollection(id);
			if (thenClose) return closeTab(page.tabId);
			setSavedIn(list.find((c) => String(c.id) === id)?.name ?? "");
			setPhase(result.ok ? "saved" : "already");
			return;
		}

		saving.current = false;
		setBusy(false);
		setError(result.status === 401 ? TOKEN_REJECTED : result.error);
	}

	// Enter in the search box: the first match, or a new collection by that name.
	async function submitQuery(thenClose: boolean) {
		const name = query.trim();
		const exact = collections.find(
			(c) => c.name.toLowerCase() === name.toLowerCase(),
		);
		const match = exact ?? filterCollections(collections, name)[0];
		if (match) return save(String(match.id), thenClose);
		if (listLoading || saving.current || tokenRejected) return;

		saving.current = true;
		setBusy(true);
		setError("");
		const config = await getConfig();
		const result = await createCollection(config.baseUrl, config.token, name);
		saving.current = false;
		setBusy(false);

		if (!result.ok) {
			setError(result.status === 401 ? TOKEN_REJECTED : result.error);
			return;
		}

		const list = [...collections, result.data.collection];
		setCollections(list);
		setQuery("");
		await cacheCollections(list);
		await save(String(result.data.collection.id), thenClose, list);
	}

	// Number keys and Ctrl/Cmd+Enter, anywhere in the popup.
	useEffect(() => {
		function onKey(event: KeyboardEvent) {
			if (event.repeat || event.altKey) return;
			const typing = event.target instanceof HTMLInputElement;
			const mod = event.ctrlKey || event.metaKey;

			if (event.key === "Enter" && mod && !typing) {
				// Otherwise the focused button is also clicked.
				event.preventDefault();
				if (phase === "main") void save(lastId, true);
				if (phase === "saved" || phase === "already") void closeTab(page.tabId);
				return;
			}

			if (phase !== "main" || typing || mod || !/^[0-9]$/.test(event.key)) {
				return;
			}
			const target =
				event.key === "0"
					? NO_COLLECTION.id
					: collections[Number(event.key) - 1]?.id;
			if (target !== undefined) void save(String(target), false);
		}

		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	const lastName = collections.find((c) => String(c.id) === lastId)?.name;
	const disabled = busy || tokenRejected;

	return (
		<div className="flex flex-col gap-3 p-3">
			<header className="flex items-center gap-2 pl-0.5">
				<img
					className="size-8 shrink-0"
					src="/trove-mark.svg"
					alt=""
					width={32}
					height={32}
				/>
				<h1 className="font-display text-xl font-black tracking-tight">
					trove
				</h1>
				<div className="ml-auto flex gap-1.5">
					{phase !== "setup" && phase !== "loading" && (
						<HeaderButton label="Open Trove" onClick={() => void openTrove()}>
							<HomeSticker className="size-5" />
						</HeaderButton>
					)}
					<HeaderButton label="Settings" onClick={openOptions}>
						<GearSticker className="size-5" />
					</HeaderButton>
				</div>
			</header>

			{phase === "setup" && (
				<Panel
					title="Let's connect"
					art={<img className="size-24 -rotate-8" src="/trove-mark.svg" alt="" />}
				>
					<p className="text-sm text-muted-foreground">
						Paste a token from your Trove, once. It takes a minute.
					</p>
					<Button
						type="button"
						className="h-11 w-full font-bold"
						onClick={openOptions}
					>
						Set it up
					</Button>
				</Panel>
			)}

			{phase === "unsupported" && (
				<Panel
					title="Can't save this one"
					art={<GemSticker className="size-20 -rotate-8" />}
				>
					<p className="text-sm text-muted-foreground">
						Only web pages (http and https) can be saved.
					</p>
					<StashButton />
				</Panel>
			)}

			{(phase === "saved" || phase === "already") && (
				// biome-ignore lint/a11y/noStaticElementInteractions: pointing only delays the auto-close
				<div
					onPointerEnter={() => setHovered(true)}
					onPointerLeave={() => setHovered(false)}
				>
					<Panel
						title={
							phase === "saved" ? "Tucked away!" : "Got this one already"
						}
						art={
							phase === "saved" ? (
								<img
									className="size-24 -rotate-8 animate-in zoom-in-50 fade-in duration-300 motion-reduce:animate-none"
									src="/trove-mark.svg"
									alt=""
								/>
							) : (
								<GemSticker className="size-20 -rotate-8" />
							)
						}
					>
						<p className="max-w-full truncate text-sm text-muted-foreground">
							{phase === "already"
								? "It was saved before."
								: savedIn
									? `in ${savedIn}`
									: "to All saved"}
						</p>
						<Button
							type="button"
							variant="secondary"
							className="h-11 w-full font-bold"
							onClick={() => void closeTab(page.tabId)}
						>
							Close this tab
						</Button>
					</Panel>
				</div>
			)}

			{phase === "main" && (
				<>
					<div className="flex items-center gap-3 rounded-[19px] bg-brand-soft p-3">
						{page.icon && (
							<img className="size-7 shrink-0 rounded-lg" src={page.icon} alt="" />
						)}
						<div className="min-w-0">
							<p
								className="line-clamp-2 text-sm leading-snug font-bold"
								title={page.title}
							>
								{page.title}
							</p>
							<p
								className="truncate text-xs text-muted-foreground"
								title={page.url}
							>
								{domainOf(page.url)}
							</p>
						</div>
					</div>

					<CollectionPicker
						collections={collections}
						lastId={lastId}
						query={query}
						onQueryChange={setQuery}
						onPick={(id, thenClose) => void save(id, thenClose)}
						onSubmitQuery={(thenClose) => void submitQuery(thenClose)}
						creatable={!listLoading}
						disabled={disabled}
					/>

					<div className="flex flex-col gap-1.5">
						<Button
							ref={saveRef}
							type="button"
							className="h-11 w-full gap-2 font-bold"
							disabled={disabled}
							onClick={(event) =>
								void save(lastId, event.ctrlKey || event.metaKey)
							}
						>
							<span className="truncate">
								{busy
									? "Saving..."
									: lastName
										? `Save to ${lastName}`
										: "Save to Trove"}
							</span>
							<Keys>Enter</Keys>
						</Button>
						<Button
							type="button"
							variant="secondary"
							className="h-11 w-full gap-2 font-bold"
							disabled={disabled}
							onClick={() => void save(lastId, true)}
						>
							Save &amp; close tab
							<Keys>Ctrl Enter</Keys>
						</Button>
						<StashButton />
					</div>

					<p
						role="status"
						aria-live="polite"
						className="-mt-1 text-center text-xs text-destructive empty:hidden"
					>
						{error}
					</p>
				</>
			)}
		</div>
	);
}

function Keys({ children }: { children: ReactNode }) {
	return (
		<span aria-hidden="true" className="shrink-0 text-xs font-medium opacity-60">
			{children}
		</span>
	);
}

function HeaderButton({
	label,
	onClick,
	children,
}: {
	label: string;
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<Button
			type="button"
			variant="secondary"
			size="icon-lg"
			aria-label={label}
			title={label}
			onClick={onClick}
		>
			{children}
		</Button>
	);
}

// The centred message used by every state that is not the save form.
function Panel({
	art,
	title,
	children,
}: {
	art: ReactNode;
	title: string;
	children: ReactNode;
}) {
	return (
		<section
			className="flex flex-col items-center gap-2.5 py-3 text-center"
			role="status"
		>
			{art}
			<h2 className="font-display text-2xl font-black tracking-tight">
				{title}
			</h2>
			{children}
		</section>
	);
}

applySystemTheme();
createRoot(document.getElementById("root")!).render(<Popup />);
