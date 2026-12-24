import {
	useNavigate,
	useRouteContext,
	useRouter,
} from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Copy, ExternalLink, Eye, FolderInput } from "lucide-react";
import {
	type KeyboardEvent as ReactKeyboardEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import { toast } from "sonner";
import { BookmarkPreview } from "#/components/bookmark-preview";
import { NewCollectionDialog } from "#/components/collection-dialog";
import { BookmarkDialog } from "#/components/new-bookmark-dialog";
import { LookingScene } from "#/components/scenes";
import {
	BalloonSticker,
	BookmarkSticker,
	BoxSticker,
	ClockSticker,
	FolderSticker,
	GearSticker,
	GemSticker,
	HomeSticker,
	PaletteSticker,
	SearchSticker,
	StarSticker,
	StickerCover,
	TrashSticker,
} from "#/components/stickers";

import {
	Command,
	CommandDialog,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "#/components/ui/command";
import { useBrokenImage } from "#/hooks/use-broken-image";
import { useDeleteBookmark } from "#/hooks/use-delete-bookmark";
import { localDay } from "#/lib/dig";
import { getDomain } from "#/lib/domain";
import { saveTheme } from "#/lib/theme";
import { readAsk } from "#/lib/wall";
import { addBookmark, searchBookmarks } from "#/server/bookmarks";
import { setBookmarkCollection } from "#/server/collections";
import { getSurprise } from "#/server/dig";

// One row returned by `searchBookmarks`.
type QuickResult = Awaited<ReturnType<typeof searchBookmarks>>["items"][number];

// Where the query is in its lifecycle: loading covers both the debounce wait
// and the network call, so the list never shows matches for an older query.
type SearchStatus = "idle" | "loading" | "error";

// One row of the palette. `value` is what the command reports when it is run.
type Row = {
	value: string;
	label: string;
	// The second, quieter line.
	note?: string;
	icon: ReactNode;
	// Extra words the row can be found by.
	keywords?: string;
	current?: boolean;
	run: () => void;
};

// The palette's second step: what to do with one bookmark, then where to move it.
type Step = { name: "actions" | "move"; bookmark: QuickResult } | null;

const sticker = "size-9! -rotate-6";

const heading = (text: string) => (
	<span className="font-display text-sm font-black text-foreground">
		{text}
	</span>
);

const tile = (icon: ReactNode) => (
	<span className="flex size-9 items-center justify-center rounded-xl bg-muted">
		{icon}
	</span>
);

// The bookmark's picture, or the same sticker tile its card falls back to.
function Thumb({ bookmark }: { bookmark: QuickResult }) {
	const { broken, imageProps } = useBrokenImage();
	// A favicon stretched over the tile would be a blur.
	if (
		!bookmark.image ||
		broken ||
		bookmark.image.includes("google.com/s2/favicons")
	) {
		return (
			<StickerCover
				seed={getDomain(bookmark.url)}
				className="size-11 shrink-0 rounded-xl *:size-7!"
			/>
		);
	}
	return (
		<img
			src={bookmark.image}
			alt=""
			loading="lazy"
			referrerPolicy="no-referrer"
			className="size-11 shrink-0 rounded-xl object-cover"
			{...imageProps}
		/>
	);
}

function Rows({ title, rows }: { title: string; rows: Row[] }) {
	if (rows.length === 0) return null;
	return (
		<CommandGroup heading={heading(title)} className="p-1.5">
			{rows.map((row) => (
				<CommandItem
					key={row.value}
					value={row.value}
					data-row={row.value}
					data-checked={row.current ? "true" : undefined}
					// The wrapper's own check mark takes room, so it shows only when set.
					className="min-h-14 gap-3 rounded-2xl! px-2.5 py-1.5 [&:not([data-checked])>svg:last-child]:hidden"
				>
					<span className="flex size-11 shrink-0 items-center justify-center">
						{row.icon}
					</span>
					<span className="flex min-w-0 flex-1 flex-col">
						<span className="truncate font-semibold">{row.label}</span>
						{row.note && (
							<span className="truncate text-xs text-muted-foreground">
								{row.note}
							</span>
						)}
					</span>
					{/* On the highlighted row only: what Enter will act on. */}
					<kbd className="invisible hidden h-6 shrink-0 items-center rounded-md border bg-background px-1.5 font-sans text-xs text-muted-foreground group-data-highlighted/command-item:visible sm:inline-flex">
						<span aria-hidden="true">↵</span>
					</kbd>
				</CommandItem>
			))}
		</CommandGroup>
	);
}

// The command palette: `Cmd/Ctrl + K` from any page, or the sidebar's Search
// row. It searches the WHOLE library through the server, runs app actions
// (new, go to, theme), saves a pasted link, and acts on one bookmark (press the
// right arrow on it).
//
// Built on the UI SDK Command primitive (wrapped in `ui/command.tsx`). Every row
// is run through the root's `onAction(value)`, and `filter={false}` because the
// server has already filtered bookmarks and the other rows are filtered here.
export function SearchCommand({
	open,
	onOpenChange,
	collections,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	// Collection names from the `_app` layout loader, shared with the sidebar.
	collections: { id: number; name: string; color: string | null }[];
}) {
	const navigate = useNavigate();
	const router = useRouter();
	const owner = useRouteContext({
		from: "/_app",
		select: (context) => context.user.role === "owner",
	});
	const search = useServerFn(searchBookmarks);
	const add = useServerFn(addBookmark);
	const move = useServerFn(setBookmarkCollection);
	const surprise = useServerFn(getSurprise);
	const deleteBookmark = useDeleteBookmark();

	const [query, setQuery] = useState("");
	const [step, setStep] = useState<Step>(null);
	// What is typed on the second step, which filters its rows.
	const [stepQuery, setStepQuery] = useState("");
	// To find the highlighted row in the page: the command only reports moves,
	// not the row it highlights by itself on opening.
	const root = useRef<HTMLDivElement>(null);
	// Opened from the palette, so they live here and outlast it.
	const [dialog, setDialog] = useState<"bookmark" | "collection" | null>(null);
	const [preview, setPreview] = useState<QuickResult | null>(null);

	const trimmed = query.trim();
	const ask = readAsk(trimmed);
	// Results remember which query produced them. If that isn't the query in the
	// box right now, they are stale and hidden while the next call runs.
	const [results, setResults] = useState<{
		q: string | null;
		items: QuickResult[];
	}>({ q: null, items: [] });
	const [status, setStatus] = useState<SearchStatus>("idle");
	// Every new request (and closing) bumps this; a reply with an older id is
	// dropped, so slow responses can't overwrite newer results.
	const requestId = useRef(0);

	// Close resets the palette so it opens clean next time. The counter bump
	// also ignores a request that was still in flight when it closed.
	useEffect(() => {
		if (open) return;
		requestId.current += 1;
		setQuery("");
		setStep(null);
		setStepQuery("");
		setResults({ q: null, items: [] });
		setStatus("idle");
	}, [open]);

	// CONCEPT: querying a server function from an effect. `useServerFn` hands
	// back a callable that looks like a normal async function in the browser
	// but runs on the server (a POST/GET to its generated endpoint). The empty
	// query (just opened, or cleared) loads at once; typed text waits 250ms
	// after the last key so a word is one request, not one per letter.
	useEffect(() => {
		if (!open) return;
		const q = trimmed;
		const id = ++requestId.current;
		// A pasted link is something to save, not to search for.
		if (readAsk(q) === "link") {
			setResults({ q, items: [] });
			setStatus("idle");
			return;
		}
		setStatus("loading");
		const timer = setTimeout(
			async () => {
				try {
					const data = await search({
						data: { q: q.slice(0, 100) || undefined },
					});
					if (id !== requestId.current) return;
					setResults({ q, items: data.items });
					setStatus("idle");
				} catch {
					if (id !== requestId.current) return;
					setResults({ q, items: [] });
					setStatus("error");
				}
			},
			q === "" ? 0 : 250,
		);
		// Typing again cancels the pending call: only the pause counts.
		return () => clearTimeout(timer);
	}, [open, trimmed, search]);

	// Global shortcut: `Cmd + K` on Apple platforms, `Ctrl + K` elsewhere.
	// Toggles closed while open; does not stack on top of another modal (the
	// same guard single-key shortcuts use in hooks/use-shortcut.ts).
	useEffect(() => {
		function handleKeyDown(event: KeyboardEvent) {
			if (event.defaultPrevented || event.repeat || event.isComposing) return;
			if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) {
				return;
			}
			if (event.key.toLowerCase() !== "k") return;
			if (open) {
				event.preventDefault();
				onOpenChange(false);
				return;
			}
			if (document.querySelector('[role="dialog"], [role="alertdialog"]')) {
				return;
			}
			event.preventDefault();
			onOpenChange(true);
		}

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [open, onOpenChange]);

	const loading = status === "loading" || results.q !== trimmed;
	const bookmarks = results.q === trimmed ? results.items : [];
	// Fewer on opening, so the actions are in view too.
	const shown = trimmed ? bookmarks : bookmarks.slice(0, 5);

	// Runs something that leaves the palette.
	function leave(then: () => void) {
		onOpenChange(false);
		then();
	}

	function openStep(next: Step) {
		setStepQuery("");
		setStep(next);
	}

	const openBookmark = (bookmark: QuickResult) =>
		// Same as clicking a card: a new tab with no way back to this page.
		leave(() => window.open(bookmark.url, "_blank", "noopener,noreferrer"));

	async function save(url: string) {
		onOpenChange(false);
		try {
			await add({ data: { url } });
			toast.success("Saved to Trove");
			await router.invalidate();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not save.");
		}
	}

	async function copy(url: string) {
		onOpenChange(false);
		try {
			await navigator.clipboard.writeText(url);
			toast.success("Link copied");
		} catch {
			toast.error("Could not copy the link.");
		}
	}

	async function moveTo(bookmark: QuickResult, id: number | null) {
		onOpenChange(false);
		if (id === bookmark.collectionId) return;
		try {
			await move({ data: { bookmarkId: bookmark.id, collectionId: id } });
			const name = collections.find((c) => c.id === id)?.name;
			toast.success(name ? `Moved to ${name}` : "Removed from its collection");
			await router.invalidate();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not move.");
		}
	}

	// Shows it in the preview: a new tab opened after a request gets blocked.
	async function surpriseMe() {
		onOpenChange(false);
		try {
			const found = await surprise({ data: { day: localDay() } });
			if (found) setPreview(found);
			else toast("Nothing to surprise you with yet");
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "That didn't work.");
		}
	}

	const needle = (step ? stepQuery : query).trim().toLowerCase();
	const matching = (rows: Row[]) =>
		rows.filter((row) =>
			`${row.label} ${row.keywords ?? ""}`.toLowerCase().includes(needle),
		);

	const bookmarkRows: Row[] = shown.map((bookmark) => ({
		value: `bookmark:${bookmark.id}`,
		label: bookmark.title || bookmark.url,
		note: `${getDomain(bookmark.url)}${bookmark.kind === "youtube" ? " · Video" : ""}`,
		icon: <Thumb bookmark={bookmark} />,
		run: () => openBookmark(bookmark),
	}));

	const saveRows: Row[] =
		ask === "words"
			? []
			: [
					{
						value: "save",
						label: "Save this link",
						note: trimmed,
						icon: <BookmarkSticker className={sticker} />,
						run: () => save(trimmed),
					},
				];

	const go = (
		to:
			| "/"
			| "/collections"
			| "/later"
			| "/dig"
			| "/let-go"
			| "/import"
			| "/admin"
			| "/settings",
		label: string,
		icon: ReactNode,
		keywords = "",
	): Row => ({
		value: `go:${to}`,
		label,
		icon,
		keywords: `go to page ${keywords}`,
		run: () => leave(() => void navigate({ to })),
	});

	const dark =
		typeof document !== "undefined" &&
		document.documentElement.classList.contains("dark");

	const actionRows = matching([
		{
			value: "new-bookmark",
			label: "New bookmark",
			icon: <BookmarkSticker className={sticker} />,
			keywords: "add save link",
			run: () => leave(() => setDialog("bookmark")),
		},
		{
			value: "new-collection",
			label: "New collection",
			icon: <FolderSticker color="blue" className={sticker} />,
			keywords: "add create folder",
			run: () => leave(() => setDialog("collection")),
		},
		{
			value: "surprise",
			label: "Surprise me",
			note: "Open a random old save",
			icon: <GemSticker className={sticker} />,
			keywords: "random lucky old",
			run: surpriseMe,
		},
		go("/", "All saved", <HomeSticker className={sticker} />, "home library"),
		go(
			"/collections",
			"Collections",
			<FolderSticker className={sticker} />,
			"folders",
		),
		go(
			"/later",
			"Later",
			<ClockSticker className={sticker} />,
			"queue watch read",
		),
		go("/dig", "Daily dig", <GemSticker className={sticker} />),
		go("/let-go", "Let go", <BalloonSticker className={sticker} />, "archive"),
		go("/import", "Import", <BoxSticker className={sticker} />, "upload"),
		...(owner
			? [go("/admin", "Admin", <StarSticker className={sticker} />, "people")]
			: []),
		go(
			"/settings",
			"Settings",
			<GearSticker className={sticker} />,
			"account password extension export",
		),
		{
			value: "theme",
			label: dark ? "Switch to light theme" : "Switch to dark theme",
			icon: <PaletteSticker className={sticker} />,
			keywords: "appearance mode dark light",
			run: () => leave(() => saveTheme(dark ? "light" : "dark")),
		},
	]);

	const collectionRows = matching(
		collections.map((collection) => ({
			value: `collection:${collection.id}`,
			label: collection.name,
			icon: (
				<FolderSticker
					color={collection.color}
					tone={collection.id}
					className={sticker}
				/>
			),
			run: () =>
				leave(
					() =>
						// CONCEPT: programmatic navigation with typed route params.
						void navigate({
							to: "/collections/$id",
							params: { id: String(collection.id) },
						}),
				),
		})),
	);

	let stepRows: Row[] = [];
	if (step?.name === "actions") {
		const { bookmark } = step;
		stepRows = matching([
			{
				value: "open",
				label: "Open",
				icon: tile(<ExternalLink aria-hidden="true" />),
				run: () => openBookmark(bookmark),
			},
			{
				value: "copy",
				label: "Copy link",
				icon: tile(<Copy aria-hidden="true" />),
				run: () => copy(bookmark.url),
			},
			{
				value: "preview",
				label: "Preview",
				icon: tile(<Eye aria-hidden="true" />),
				keywords: "details summary",
				run: () => leave(() => setPreview(bookmark)),
			},
			{
				value: "move",
				label: "Move to collection",
				icon: tile(<FolderInput aria-hidden="true" />),
				keywords: "folder",
				run: () => openStep({ name: "move", bookmark }),
			},
			{
				value: "delete",
				label: "Delete",
				note: "You can undo it",
				icon: <TrashSticker className={sticker} />,
				keywords: "remove",
				run: () =>
					leave(
						() =>
							void deleteBookmark(bookmark.id, bookmark.title || bookmark.url),
					),
			},
		]);
	} else if (step) {
		const { bookmark } = step;
		stepRows = matching(
			[{ id: null, name: "No collection", color: null }, ...collections].map(
				(collection) => ({
					value: `move:${collection.id}`,
					label: collection.name,
					current: collection.id === bookmark.collectionId,
					icon:
						collection.id === null ? (
							tile(<FolderInput aria-hidden="true" />)
						) : (
							<FolderSticker
								color={collection.color}
								tone={collection.id}
								className={sticker}
							/>
						),
					run: () => moveTo(bookmark, collection.id),
				}),
			),
		);
	}

	// Held back while loading: shown first, the fixed rows take the highlight and
	// Enter would run one of them instead of opening the newest save.
	const ready = !loading;
	const all = step
		? stepRows
		: [
				...bookmarkRows,
				...saveRows,
				...(ready ? [...actionRows, ...collectionRows] : []),
			];

	// Right arrow (with the cursor at the end) opens the bookmark's actions.
	function openActions() {
		const row = root.current?.querySelector<HTMLElement>(
			"[data-row][data-highlighted]",
		)?.dataset.row;
		const bookmark = bookmarks.find((item) => `bookmark:${item.id}` === row);
		if (bookmark) openStep({ name: "actions", bookmark });
		return Boolean(bookmark);
	}

	function back() {
		openStep(
			step?.name === "move"
				? { name: "actions", bookmark: step.bookmark }
				: null,
		);
	}

	// UI SDK Command spends Escape on clearing the query before the dialog sees
	// it, so keys are caught on the way down.
	function handleKeys(event: ReactKeyboardEvent) {
		const input = event.target as HTMLInputElement;
		let handled = false;
		if (event.key === "Escape") {
			handled = true;
			if (step) back();
			else onOpenChange(false);
		} else if (step) {
			if (
				(event.key === "Backspace" || event.key === "ArrowLeft") &&
				!stepQuery
			) {
				handled = true;
				back();
			}
		} else if (
			event.key === "ArrowRight" &&
			input.selectionStart === input.value.length
		) {
			handled = openActions();
		}
		if (!handled) return;
		event.preventDefault();
		event.stopPropagation();
	}

	return (
		<>
			<CommandDialog
				open={open}
				onOpenChange={onOpenChange}
				title="Search Trove"
				description="Search bookmarks, run an action, or paste a link to save it."
				className="top-[12%] rounded-[28px]! sm:max-w-2xl"
			>
				<div ref={root} className="contents" onKeyDownCapture={handleKeys}>
					<Command
						filter={false}
						query={step ? stepQuery : query}
						onQueryChange={step ? setStepQuery : setQuery}
						onAction={(value) => all.find((row) => row.value === value)?.run()}
						status={step ? "idle" : status}
						className="gap-1 rounded-[28px] p-2 **:data-[slot=input-group]:h-14! **:data-[slot=input-group]:rounded-full!"
					>
						<CommandInput
							placeholder={
								step?.name === "move"
									? "Move to…"
									: step
										? "Do what with it?"
										: "Search, or paste a link…"
							}
							aria-label={
								step ? "Filter the options" : "Search or run a command"
							}
							autoFocus
							className="font-display text-base font-black tracking-tight sm:text-xl"
						/>
						{step && (
							<button
								type="button"
								onClick={back}
								className="mx-2 mt-1 flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-left text-xs font-bold"
							>
								<ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
								<span className="sr-only">Back from </span>
								<span className="truncate">
									{step.bookmark.title || step.bookmark.url}
								</span>
							</button>
						)}
						<CommandList className="max-h-[min(60vh,32rem)] px-0.5 pb-1">
							<CommandEmpty className="py-10">
								{!step && !loading && status !== "error" ? (
									// Plays no loop worth pausing: a control here would sit
									// inside the list.
									<LookingScene
										pausable={false}
										className="mx-auto mb-3 max-w-60 [&_*]:[animation-iteration-count:1]!"
									/>
								) : (
									<SearchSticker className="mx-auto mb-3 size-16 -rotate-6" />
								)}
								{step
									? "Nothing matches."
									: status === "error"
										? "Couldn't search bookmarks. Check your connection and try again."
										: loading
											? "Searching..."
											: `Nothing matches "${trimmed}".`}
							</CommandEmpty>
							{step ? (
								<Rows
									title={step.name === "move" ? "Move to" : "Actions"}
									rows={stepRows}
								/>
							) : (
								<>
									{ask === "link" && <Rows title="Save" rows={saveRows} />}
									<Rows
										title={trimmed ? "Bookmarks" : "Recently saved"}
										rows={bookmarkRows}
									/>
									{ask === "maybe" && <Rows title="Save" rows={saveRows} />}
									{ready && <Rows title="Actions" rows={actionRows} />}
									{ready && <Rows title="Collections" rows={collectionRows} />}
								</>
							)}
						</CommandList>
						<div className="hidden items-center justify-center gap-4 border-t pt-2 text-xs font-semibold text-muted-foreground sm:flex">
							<span aria-hidden="true">↑↓ move</span>
							<span aria-hidden="true">↵ run</span>
							{!step && bookmarkRows.length > 0 && (
								<button
									type="button"
									onClick={openActions}
									className="font-semibold hover:text-foreground"
								>
									→ actions
								</button>
							)}
							<span aria-hidden="true">esc {step ? "back" : "close"}</span>
						</div>
					</Command>
				</div>
			</CommandDialog>
			<BookmarkDialog
				open={dialog === "bookmark"}
				onOpenChange={(next) => setDialog(next ? "bookmark" : null)}
			/>
			{/* Mounted only while wanted, so each time it starts empty. */}
			{dialog === "collection" && (
				<NewCollectionDialog open onOpenChange={() => setDialog(null)} />
			)}
			<BookmarkPreview
				bookmark={preview}
				collectionName={
					collections.find((c) => c.id === preview?.collectionId)?.name
				}
				onClose={() => setPreview(null)}
			/>
		</>
	);
}
