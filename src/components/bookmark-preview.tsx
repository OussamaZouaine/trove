import { ExternalLink, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { useSummarize } from "#/components/summarize-bookmark-button";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "#/components/ui/dialog";
import type { bookmarks } from "#/db/schema.server";
import { useBrokenImage } from "#/hooks/use-broken-image";
import { getDomain } from "#/lib/domain";

type Bookmark = typeof bookmarks.$inferSelect;

// What a wall tile leaves out: description, summary, tags and collection. One
// dialog for the whole page, holding its own copy of the bookmark, so it stays
// open when the list refreshes underneath it.
export function BookmarkPreview({
	bookmark,
	collectionName,
	onClose,
}: {
	bookmark: Bookmark | null;
	collectionName?: string;
	onClose: () => void;
}) {
	return (
		<Dialog
			open={bookmark !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<DialogContent className="max-h-[85dvh] gap-4 overflow-y-auto sm:max-w-lg">
				{bookmark && (
					<Body
						key={bookmark.id}
						bookmark={bookmark}
						collectionName={collectionName}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}

function Body({
	bookmark,
	collectionName,
}: {
	bookmark: Bookmark;
	collectionName?: string;
}) {
	const { busy, error, summarize } = useSummarize(bookmark.id);
	const [fresh, setFresh] = useState<{
		summary: string | null;
		tags: string[] | null;
	}>();
	const { broken, imageProps } = useBrokenImage();
	const summary = fresh?.summary ?? bookmark.summary;
	const tags = fresh?.tags ?? bookmark.tags ?? [];
	const video = bookmark.kind === "youtube";
	const saved = bookmark.createdAt.toLocaleDateString("en-GB", {
		day: "numeric",
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	});

	return (
		<>
			{bookmark.image &&
				!broken &&
				!bookmark.image.includes("google.com/s2/favicons") && (
					<img
						src={bookmark.image}
						alt=""
						referrerPolicy="no-referrer"
						className="mt-8 aspect-video w-full rounded-2xl object-cover"
						{...imageProps}
					/>
				)}
			<div className="flex flex-col gap-1 pr-8">
				<DialogTitle className="font-display text-xl leading-tight font-black break-words">
					{bookmark.title ?? bookmark.url}
				</DialogTitle>
				<DialogDescription className="text-xs">
					{[
						// For YouTube the description column holds the channel name.
						video ? bookmark.description : null,
						getDomain(bookmark.url),
						collectionName,
						`saved ${saved}`,
					]
						.filter(Boolean)
						.join(" · ")}
				</DialogDescription>
			</div>
			{summary && (
				<section className="flex flex-col gap-1">
					<h3 className="text-sm font-semibold">Summary</h3>
					<p className="text-sm text-muted-foreground">{summary}</p>
				</section>
			)}
			{!video && bookmark.description && (
				<section className="flex flex-col gap-1">
					<h3 className="text-sm font-semibold">Description</h3>
					<p className="text-sm text-muted-foreground">
						{bookmark.description}
					</p>
				</section>
			)}
			{!summary && (video || !bookmark.description) && (
				<p className="text-sm text-muted-foreground">
					No description yet. Summarize to get one.
				</p>
			)}
			{tags.length > 0 && (
				<p className="text-xs font-medium text-muted-foreground">
					{tags.map((tag) => `#${tag}`).join("  ")}
				</p>
			)}
			{error && (
				<p role="alert" className="text-sm font-medium text-destructive">
					{error}
				</p>
			)}
			<div className="flex flex-wrap gap-2">
				<Button
					render={
						// biome-ignore lint/a11y/useAnchorContent: the Button supplies the content.
						<a href={bookmark.url} target="_blank" rel="noopener noreferrer" />
					}
					className="h-11 rounded-full px-5"
				>
					<ExternalLink aria-hidden="true" />
					Open
				</Button>
				<Button
					type="button"
					variant="outline"
					disabled={busy}
					aria-busy={busy}
					onClick={async () => setFresh(await summarize())}
					className="h-11 rounded-full px-5"
				>
					{busy ? (
						<Loader2
							className="animate-spin motion-reduce:animate-none"
							aria-hidden="true"
						/>
					) : (
						<Sparkles aria-hidden="true" />
					)}
					{busy ? "Summarizing..." : summary ? "Redo summary" : "Summarize"}
				</Button>
			</div>
		</>
	);
}
