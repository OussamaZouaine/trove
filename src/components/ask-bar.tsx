import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "#/components/ui/button";
import { useSearchText } from "#/hooks/use-search-text";
import { readAsk } from "#/lib/wall";
import { addBookmark } from "#/server/bookmarks";

// The home page's one big field: type words to search, paste a link to save it.
export function AskBar({
	value,
	onSearch,
}: {
	// The current `?q=` of the URL.
	value: string;
	onSearch: (query: string) => void;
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

	async function save() {
		setError("");
		setSaving(true);
		try {
			await add({ data: { url: text } });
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
				className="flex items-center gap-2 border-b-[3px] border-foreground pb-2 transition-colors focus-within:border-brand"
			>
				<input
					value={text}
					onChange={(e) => {
						setText(e.target.value);
						setError("");
					}}
					onKeyDown={(e) => {
						if (e.key === "Escape" && text) clear();
					}}
					placeholder="Find it, or paste it…"
					aria-label="Search your bookmarks, or paste a link to save"
					autoComplete="off"
					className="h-12 min-w-0 flex-1 bg-transparent font-display text-2xl font-black tracking-tight outline-none placeholder:text-muted-foreground/70 sm:h-14 sm:text-4xl lg:text-5xl"
				/>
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
