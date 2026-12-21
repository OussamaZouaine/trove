// Popup entry. WXT reads `entrypoints/popup/` as the toolbar popup, so the
// manifest's `action.default_popup` is generated from this folder — there is no
// manifest.json to keep in sync.
//
// React + shadcn/ui (on the UI SDK base): the popup shows the current tab, lets
// the user pick or create a collection, then POSTs the URL to Trove's extension
// API. Styling uses the same design tokens as the app (assets/styles.css).
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import "../../assets/styles.css";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../../components/ui/select";
import {
	type Collection,
	type StoredConfig,
	createCollection,
	fetchCollections,
	getConfig,
	rememberCollection,
	saveBookmark,
} from "../../lib/api";
import { applySystemTheme } from "../../lib/theme";
import { cn } from "../../lib/utils";

// `Select` works on strings, so "No collection" gets a sentinel value that is
// mapped back to an empty selection before saving.
const NO_COLLECTION = "none";

type Status = { text: string; kind: "" | "success" | "error" };

type Phase = "loading" | "setup" | "main";

function openOptions() {
	browser.runtime.openOptionsPage();
}

function Popup() {
	const [phase, setPhase] = useState<Phase>("loading");
	const [pageTitle, setPageTitle] = useState("");
	const [pageUrl, setPageUrl] = useState("");
	const [currentUrl, setCurrentUrl] = useState<string | null>(null);
	const [canSave, setCanSave] = useState(false);
	const [collections, setCollections] = useState<Collection[]>([]);
	const [collectionId, setCollectionId] = useState("");
	const [newFormOpen, setNewFormOpen] = useState(false);
	const [newName, setNewName] = useState("");
	const [creating, setCreating] = useState(false);
	const [saving, setSaving] = useState(false);
	const [saved, setSaved] = useState(false);
	const [tokenRejected, setTokenRejected] = useState(false);
	const [status, setStatus] = useState<Status>({ text: "", kind: "" });

	const saveRef = useRef<HTMLButtonElement>(null);
	const toggleRef = useRef<HTMLButtonElement>(null);
	const nameRef = useRef<HTMLInputElement>(null);
	// Set when closing the form from Cancel/Escape: the New button is only
	// mounted after the next render, so focus has to wait for the effect.
	const focusToggleOnClose = useRef(false);

	useEffect(() => {
		if (newFormOpen) {
			nameRef.current?.focus();
		} else if (focusToggleOnClose.current) {
			focusToggleOnClose.current = false;
			toggleRef.current?.focus();
		}
	}, [newFormOpen]);

	useEffect(() => {
		let cancelled = false;

		async function loadCollections(config: StoredConfig) {
			const result = await fetchCollections(config.baseUrl, config.token);
			if (cancelled) return;

			if (!result.ok) {
				if (result.status === 401) {
					setTokenRejected(true);
					setStatus({
						text: "Token rejected. Open settings to fix it.",
						kind: "error",
					});
					return;
				}
				// Saving can still work even if this list failed; say so quietly.
				setStatus({ text: "Could not load collections.", kind: "error" });
				return;
			}

			const list = result.data.collections ?? [];
			setCollections(list);
			// Restore the collection used last time, if it still exists.
			if (config.collectionId && list.some((c) => String(c.id) === config.collectionId)) {
				setCollectionId(config.collectionId);
			}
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
			if (cancelled) return;
			const url = tab?.url ?? "";

			if (!/^https?:/i.test(url)) {
				setPageTitle("This page can't be saved");
				setPageUrl(url);
				setCanSave(false);
				setStatus({
					text: "Only http(s) pages can be saved.",
					kind: "error",
				});
				setPhase("main");
				return;
			}

			setCurrentUrl(url);
			setPageTitle(tab?.title || url);
			setPageUrl(url);
			setCanSave(true);
			setPhase("main");
			await loadCollections(config);
		}

		void init();
		return () => {
			cancelled = true;
		};
	}, []);

	const items = useMemo(
		() => [
			{ value: NO_COLLECTION, label: "No collection" },
			...collections.map((collection) => ({
				value: String(collection.id),
				label: collection.name,
			})),
		],
		[collections],
	);

	function openNewCollection() {
		setNewName("");
		setStatus({ text: "", kind: "" });
		setNewFormOpen(true);
	}

	function closeNewCollection(focusToggle: boolean) {
		focusToggleOnClose.current = focusToggle;
		setNewFormOpen(false);
		setNewName("");
		setCreating(false);
	}

	async function createNewCollection() {
		const name = newName.trim();
		if (!name) {
			setStatus({ text: "Give the collection a name.", kind: "error" });
			nameRef.current?.focus();
			return;
		}

		const config = await getConfig();
		setCreating(true);
		setStatus({ text: "", kind: "" });

		const result = await createCollection(config.baseUrl, config.token, name);

		if (result.ok) {
			const created = result.data.collection;
			setCollections((current) => [...current, created]);
			setCollectionId(String(created.id));
			await rememberCollection(String(created.id));
			closeNewCollection(false);
			setStatus({ text: `Created "${created.name}".`, kind: "success" });
			saveRef.current?.focus();
			return;
		}

		setStatus({
			text:
				result.status === 401
					? "Token rejected. Open settings to fix it."
					: result.error,
			kind: "error",
		});
		setCreating(false);
		nameRef.current?.focus();
	}

	async function save() {
		if (!currentUrl) return;

		const config = await getConfig();
		const collectionIdToSend = collectionId ? Number(collectionId) : undefined;

		setSaving(true);
		setStatus({ text: "", kind: "" });

		const result = await saveBookmark(
			config.baseUrl,
			config.token,
			currentUrl,
			collectionIdToSend,
		);

		if (result.ok) {
			await rememberCollection(collectionId);
			const title = result.data.bookmark.title;
			setStatus({
				text: title ? `Saved: ${title}` : "Saved.",
				kind: "success",
			});
			setSaving(false);
			setSaved(true);
			// The popup is a tiny window; closing it is the clearest "done".
			setTimeout(() => window.close(), 1200);
			return;
		}

		if (result.status === 409) {
			setStatus({ text: "Already in Trove.", kind: "" });
		} else if (result.status === 401) {
			setStatus({
				text: "Token rejected. Open settings to fix it.",
				kind: "error",
			});
		} else {
			setStatus({ text: result.error, kind: "error" });
		}
		setSaving(false);
	}

	const saveLabel = saving ? "Saving..." : saved ? "Saved" : "Save to Trove";

	return (
		<div className="flex flex-col p-4">
			<header className="mb-4 flex items-center gap-2">
				<img
					className="size-6 shrink-0"
					src="/trove-mark.svg"
					alt=""
					width={24}
					height={24}
				/>
				<h1 className="text-base font-semibold tracking-tight">Trove</h1>
				<Button
					id="open-settings"
					type="button"
					variant="ghost"
					size="sm"
					className="ml-auto text-muted-foreground"
					onClick={openOptions}
				>
					Settings
				</Button>
			</header>

			{/* No token yet: the only useful action is the options page. */}
			{phase === "setup" && (
				<section id="setup" className="flex flex-col gap-2">
					<p className="text-sm font-medium">
						Connect the extension to your Trove first.
					</p>
					<p className="text-xs leading-relaxed text-muted-foreground">
						Create a token in Trove under Settings → Browser extension, then
						paste it here.
					</p>
					<Button
						id="setup-button"
						type="button"
						className="mt-1 w-full"
						onClick={openOptions}
					>
						Open settings
					</Button>
				</section>
			)}

			{/* The normal case: current page, collection picker, Save. */}
			{phase === "main" && (
				<section id="main" className="flex flex-col">
					<div className="mb-3.5 rounded-2xl border border-border bg-card p-3">
						<p
							id="page-title"
							className="truncate text-sm font-semibold"
							title={pageTitle}
						>
							{pageTitle}
						</p>
						<p
							id="page-url"
							className="truncate text-xs text-muted-foreground"
							title={pageUrl}
						>
							{pageUrl}
						</p>
					</div>

					<div className="mb-3.5 flex flex-col gap-1.5">
						<Label
							htmlFor="collection"
							className="text-xs text-muted-foreground"
						>
							Collection
						</Label>
						<div className="flex items-center gap-2">
							<Select
								items={items}
								value={collectionId || NO_COLLECTION}
								onValueChange={(value) =>
									setCollectionId(
										!value || value === NO_COLLECTION ? "" : value,
									)
								}
							>
								<SelectTrigger
									id="collection"
									className="min-w-0 flex-1 bg-background"
								>
									<SelectValue placeholder="No collection" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value={NO_COLLECTION}>No collection</SelectItem>
									{collections.map((collection) => (
										<SelectItem
											key={collection.id}
											value={String(collection.id)}
										>
											{collection.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{!newFormOpen && (
								<Button
									ref={toggleRef}
									id="new-collection-toggle"
									type="button"
									variant="outline"
									disabled={tokenRejected}
									title="Create a new collection"
									className="shrink-0"
									onClick={openNewCollection}
								>
									New
								</Button>
							)}
						</div>
					</div>

					{newFormOpen && (
						<form
							id="new-collection-form"
							className="mb-3.5 flex flex-col gap-2"
							onSubmit={(event) => {
								event.preventDefault();
								void createNewCollection();
							}}
						>
							<Input
								ref={nameRef}
								id="new-collection-name"
								type="text"
								value={newName}
								onChange={(event) => setNewName(event.target.value)}
								placeholder="New collection name"
								maxLength={60}
								autoComplete="off"
								aria-label="New collection name"
								className="bg-background"
								onKeyDown={(event) => {
									if (event.key === "Escape") {
										event.preventDefault();
										closeNewCollection(true);
									}
								}}
							/>
							<div className="flex items-center gap-2">
								<Button
									id="new-collection-create"
									type="submit"
									disabled={creating}
								>
									{creating ? "Creating..." : "Create"}
								</Button>
								<Button
									id="new-collection-cancel"
									type="button"
									variant="ghost"
									className="text-muted-foreground"
									onClick={() => closeNewCollection(true)}
								>
									Cancel
								</Button>
							</div>
						</form>
					)}

					<Button
						ref={saveRef}
						id="save"
						type="button"
						className="w-full"
						disabled={!canSave || saving || saved || tokenRejected}
						onClick={() => {
							void save();
						}}
					>
						{saveLabel}
					</Button>
					<p
						id="status"
						role="status"
						aria-live="polite"
						className={cn(
							"mt-2.5 min-h-[18px] text-xs",
							status.kind === "success" && "font-medium text-mint",
							status.kind === "error" && "text-destructive",
						)}
					>
						{status.text}
					</p>
				</section>
			)}
		</div>
	);
}

applySystemTheme();
createRoot(document.getElementById("root")!).render(<Popup />);
