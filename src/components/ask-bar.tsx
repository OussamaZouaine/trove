import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { X } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { useSearchText } from "#/hooks/use-search-text";
import { useShortcut } from "#/hooks/use-shortcut";
import { readAsk } from "#/lib/wall";
import { addBookmark } from "#/server/bookmarks";

// The home page's one big field: type words to search, paste a link to save it.
export function AskBar({
	value,
	onSearch,
	collectionId,
}: {
	// The current `?q=` of the URL.
	value: string;
	onSearch: (query: string) => void;
	// On a collection's page: searches it, and saves pasted links into it.
	collectionId?: number;
}) {
	const router = useRouter();
	const add = useServerFn(addBookmark);
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);
	const { text, setText, clear } = useSearchText(value, onSearch, (next) =>
		// A link is something to save, so it doesn't filter the wall away.
		readAsk(next) === "link" ? "" : next.trim().slice(0, 100),
	);
	const kind = readAsk(text);
	const input = useRef<HTMLInputElement>(null);
	// Selected, so typing replaces an old search and a paste replaces it too.
	useShortcut("/", () => input.current?.select());

	async function save() {
		setError("");
		setSaving(true);
		try {
			const { moved } = await add({ data: { url: text, collectionId } });
			if (moved) toast.success("Already saved, so I moved it into here.");
			clear();
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setSaving(false);
		}
	}

	return (
		<div className="flex flex-col gap-2">
			<form
				onSubmit={(event: FormEvent) => {
					event.preventDefault();
					// Enter saves only an unmistakable link: "node.js" is a search.
					if (kind === "link" && !saving) save();
				}}
				className="group flex items-center gap-2 border-b-[3px] border-foreground pb-2 transition-colors focus-within:border-brand"
			>
				<input
					ref={input}
					value={text}
					onChange={(e) => {
						setText(e.target.value);
						setError("");
					}}
					onKeyDown={(e) => {
						if (e.key !== "Escape") return;
						// First Escape empties the field, the next one leaves it.
						if (text) clear();
						else e.currentTarget.blur();
					}}
					placeholder="Find it, or paste it…"
					aria-label={
						collectionId === undefined
							? "Search your bookmarks, or paste a link to save"
							: "Search this collection, or paste a link to save into it"
					}
					aria-keyshortcuts="/"
					autoComplete="off"
					className="h-12 min-w-0 flex-1 bg-transparent font-display text-2xl font-black tracking-tight outline-none placeholder:text-muted-foreground/70 sm:h-14 sm:text-4xl lg:text-5xl"
				/>
				{!text && (
					<kbd className="hidden h-8 min-w-8 items-center justify-center rounded-lg border font-sans text-sm font-medium text-muted-foreground group-focus-within:hidden sm:inline-flex">
						<span aria-hidden="true">/</span>
					</kbd>
				)}
				{text && (
					<Button
						type="button"
						variant="ghost"
						size="icon-lg"
						className="rounded-full"
						aria-label="Clear"
						onClick={clear}
					>
						<X aria-hidden="true" />
					</Button>
				)}
				{kind !== "words" && (
					<Button
						type="button"
						disabled={saving}
						onClick={save}
						className="h-11 shrink-0 rounded-full px-5"
					>
						{saving ? "Saving..." : "Save link"}
					</Button>
				)}
			</form>
			{error && (
				<p role="alert" className="text-sm font-medium text-destructive">
					{error}
				</p>
			)}
		</div>
	);
}
