// Popup entry. WXT reads `entrypoints/popup/` as the toolbar popup, so the
// manifest's `action.default_popup` is generated from this folder.
//
// It is built for one keystroke: the last-used collection is preselected and
// Save has focus, so opening the popup and pressing Enter saves the page.
import { SettingsIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import "../../assets/styles.css";
import { CollectionPicker } from "../../components/collection-picker";
import { Button } from "../../components/ui/button";
import {
	type Collection,
	cacheCollections,
	createCollection,
	fetchCollections,
	getCachedCollections,
	getConfig,
	rememberCollection,
	type StoredConfig,
	saveBookmark,
} from "../../lib/api";
import { applySystemTheme } from "../../lib/theme";
import { cn } from "../../lib/utils";

type Status = { text: string; kind: "" | "error" };

type Phase = "loading" | "setup" | "unsupported" | "main" | "saved";

type Page = { url: string; title: string; icon?: string };

const TOKEN_REJECTED = "Token rejected. Open settings to fix it.";

function openOptions() {
	browser.runtime.openOptionsPage();
}

function domainOf(url: string) {
	return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : url;
}

// A die-cut sticker like the app's (the extension can't import app code). The
// white edge is the stroke drawn under the fill.
function SavedSticker() {
	return (
		<svg
			viewBox="0 0 64 64"
			aria-hidden="true"
			className="size-16 -rotate-6 animate-in zoom-in-50 fade-in duration-300 motion-reduce:animate-none"
			style={{ filter: "drop-shadow(0 2px 3px rgb(0 0 0 / 0.18))" }}
		>
			<circle
				cx="32"
				cy="32"
				r="25"
				fill="#2fc48d"
				stroke="#fff"
				strokeWidth="5"
				paintOrder="stroke"
			/>
			<path
				d="M21 33l8 8 15-17"
				fill="none"
				stroke="#fff"
				strokeWidth="6"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function Popup() {
	const [phase, setPhase] = useState<Phase>("loading");
	const [page, setPage] = useState<Page>({ url: "", title: "" });
	const [collections, setCollections] = useState<Collection[]>([]);
	const [collectionId, setCollectionId] = useState("");
	const [busy, setBusy] = useState(false);
	const [tokenRejected, setTokenRejected] = useState(false);
	const [status, setStatus] = useState<Status>({ text: "", kind: "" });
	// Creating waits for the first list: whichever answer came last would
	// otherwise overwrite the other.
	const [listLoading, setListLoading] = useState(true);
	const saveRef = useRef<HTMLButtonElement>(null);
	const picked = useRef(false);
	const createFailed = useRef(false);

	// Also runs when a create finishes: focus() on the still-disabled button
	// inside that handler would be ignored. After a failed create, focus goes
	// back to the typed name, so Enter doesn't save somewhere else.
	useEffect(() => {
		if (phase !== "main" || busy) return;
		if (createFailed.current) {
			createFailed.current = false;
			document.querySelector("input")?.focus();
			return;
		}
		saveRef.current?.focus();
	}, [phase, busy]);

	useEffect(() => {
		let cancelled = false;

		async function loadCollections(config: StoredConfig) {
			const result = await fetchCollections(config.baseUrl, config.token);
			if (cancelled) return;

			if (!result.ok) {
				if (result.status === 401) {
					setTokenRejected(true);
					setStatus({ text: TOKEN_REJECTED, kind: "error" });
					return;
				}
				// Saving can still work even if this list failed.
				setStatus({ text: "Could not refresh collections.", kind: "error" });
				return;
			}

			const list = result.data.collections ?? [];
			setCollections(list);
			// The remembered collection may have been deleted in the app.
			setCollectionId((id) => {
				const wanted = id || (picked.current ? "" : config.collectionId);
				return list.some((c) => String(c.id) === wanted) ? wanted : "";
			});
			await cacheCollections(list);
		}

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

			setPage({ url, title: tab?.title || url, icon: tab?.favIconUrl });
			if (!/^https?:/i.test(url)) {
				setPhase("unsupported");
				return;
			}

			setCollections(cached);
			// Only select an id the list has: Enter can land before the refresh.
			setCollectionId(
				cached.some((c) => String(c.id) === config.collectionId)
					? config.collectionId
					: "",
			);
			setPhase("main");
			await loadCollections(config);
			setListLoading(false);
		}

		void init();
		return () => {
			cancelled = true;
		};
	}, []);

	async function create(name: string) {
		const config = await getConfig();
		setBusy(true);
		setStatus({ text: "", kind: "" });

		const result = await createCollection(config.baseUrl, config.token, name);
		createFailed.current = !result.ok;
		setBusy(false);

		if (!result.ok) {
			setStatus({
				text: result.status === 401 ? TOKEN_REJECTED : result.error,
				kind: "error",
			});
			return false;
		}

		const created = result.data.collection;
		const list = [...collections, created];
		setCollections(list);
		setCollectionId(String(created.id));
		await cacheCollections(list);
		await rememberCollection(String(created.id));
		return true;
	}

	function select(id: string) {
		picked.current = true;
		setCollectionId(id);
		// A second Enter now saves.
		saveRef.current?.focus();
	}

	async function save() {
		const config = await getConfig();

		setBusy(true);
		setStatus({ text: "", kind: "" });

		const result = await saveBookmark(
			config.baseUrl,
			config.token,
			page.url,
			collectionId ? Number(collectionId) : undefined,
		);

		if (result.ok) {
			await rememberCollection(collectionId);
			setPhase("saved");
			// The popup is a tiny window; closing it is the clearest "done".
			setTimeout(() => window.close(), 1200);
			return;
		}

		setBusy(false);
		if (result.status === 409) {
			setStatus({ text: "Already in Trove.", kind: "" });
		} else {
			setStatus({
				text: result.status === 401 ? TOKEN_REJECTED : result.error,
				kind: "error",
			});
		}
	}

	const collectionName = collections.find(
		(c) => String(c.id) === collectionId,
	)?.name;

	return (
		<div className="flex flex-col gap-3 p-3">
			<header className="flex items-center gap-2 pl-1">
				<img
					className="size-6 shrink-0"
					src="/trove-mark.svg"
					alt=""
					width={24}
					height={24}
				/>
				<h1 className="text-base font-semibold tracking-tight">Trove</h1>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="ml-auto rounded-full text-muted-foreground"
					aria-label="Settings"
					title="Settings"
					onClick={openOptions}
				>
					<SettingsIcon />
				</Button>
			</header>

			{phase === "setup" && (
				<section className="flex flex-col gap-2 px-1">
					<p className="text-sm font-medium">
						Connect the extension to your Trove first.
					</p>
					<p className="text-xs leading-relaxed text-muted-foreground">
						Create a token in Trove under Settings → Browser extension, then
						paste it here.
					</p>
					<Button
						type="button"
						className="mt-1 h-10 w-full rounded-full"
						onClick={openOptions}
					>
						Open settings
					</Button>
				</section>
			)}

			{phase === "unsupported" && (
				<p className="px-1 pb-2 text-sm text-muted-foreground" role="status">
					This page can't be saved. Only http(s) pages can.
				</p>
			)}

			{phase === "saved" && (
				<div
					className="flex flex-col items-center gap-2 py-6 text-center"
					role="status"
				>
					<SavedSticker />

					<p className="text-sm font-semibold">Saved</p>
					<p className="max-w-full truncate px-4 text-xs text-muted-foreground">
						{collectionName ? `in ${collectionName}` : "to All saved"}
					</p>
				</div>
			)}

			{phase === "main" && (
				<>
					<div className="flex items-center gap-2.5 rounded-2xl bg-muted p-3">
						{page.icon && (
							<img className="size-4 shrink-0" src={page.icon} alt="" />
						)}
						<div className="min-w-0">
							<p
								className="line-clamp-2 text-sm leading-snug font-semibold"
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
						selectedId={collectionId}
						onSelect={select}
						onCreate={create}
						creatable={!listLoading}
						disabled={busy || tokenRejected}
					/>

					<Button
						ref={saveRef}
						type="button"
						className="h-10 w-full rounded-full"
						disabled={busy || tokenRejected}
						onClick={() => {
							void save();
						}}
					>
						<span className="truncate">
							{busy
								? "Saving..."
								: collectionName
									? `Save to ${collectionName}`
									: "Save to Trove"}
						</span>
					</Button>
					<p
						role="status"
						aria-live="polite"
						className={cn(
							"-mt-1 px-1 text-center text-xs empty:hidden",
							status.kind === "error" && "text-destructive",
						)}
					>
						{status.text}
					</p>
				</>
			)}
		</div>
	);
}

applySystemTheme();
createRoot(document.getElementById("root")!).render(<Popup />);
