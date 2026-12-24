import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { AlignLeft, Image, Play } from "lucide-react";
import { SearchSticker } from "#/components/stickers";
import { TroveMark } from "#/components/trove-logo";
import { Button, buttonVariants } from "#/components/ui/button";

const action = "h-11 px-5 font-semibold";

// Shown on a board when the search and filters leave nothing. It only offers
// ways out that the current filters make sense of.
export function NoMatches({
	query,
	kind,
	others,
	hasTags,
	inCollection,
	onShowOthers,
	onDropTags,
	onClearSearch,
}: {
	query: string;
	kind?: "video" | "link";
	// Matches of every type for the same search and tags.
	others: number;
	hasTags: boolean;
	inCollection: boolean;
	onShowOthers: () => void;
	onDropTags: () => void;
	onClearSearch: () => void;
}) {
	const otherKind = kind === "video" ? "link" : "video";
	const hidden = kind ? others : 0;
	return (
		<div className="flex flex-col items-center gap-3 py-8 text-center">
			{/* A new search plays the scene again. */}
			<Scene key={query} />
			<h2 className="max-w-full font-display text-2xl font-black tracking-tight break-words">
				{query ? (
					<>
						No{" "}
						<mark className="inline-block max-w-full -rotate-2 rounded-xl bg-poster-butter px-2.5 break-all text-poster-ink">
							{query}
						</mark>{" "}
						in here
					</>
				) : (
					"Nothing matches those filters"
				)}
			</h2>
			<p className="text-sm text-muted-foreground">
				{hidden > 0
					? `I looked under every card. But ${hidden} ${otherKind}${hidden === 1 ? " matches" : "s match"} if you stop filtering by ${kind === "video" ? "Videos" : "Links"}.`
					: query
						? "I looked under every card. Try fewer words, or paste a link above to save it."
						: "I looked under every card."}
			</p>
			<div className="mt-2 flex flex-wrap justify-center gap-3">
				{hidden > 0 && (
					<Button type="button" className={action} onClick={onShowOthers}>
						Show {hidden === 1 ? `the ${otherKind}` : `${hidden} ${otherKind}s`}
					</Button>
				)}
				{hasTags && (
					<Button
						type="button"
						variant="outline"
						className={action}
						onClick={onDropTags}
					>
						Drop the tags
					</Button>
				)}
				{query && (
					<Button
						type="button"
						variant="outline"
						className={action}
						onClick={onClearSearch}
					>
						Clear search
					</Button>
				)}
				{query && inCollection && (
					<Link
						to="/"
						search={{ q: query }}
						// `cn` drops the variant's own height in favour of `action`.
						className={cn(buttonVariants({ variant: "outline" }), action)}
					>
						Search all saves
					</Link>
				)}
			</div>
		</div>
	);
}

// The buddy walks along three cards, lifting each one and finding nothing. The
// buddy's stops are the centres of the three columns, so keep them equal. Its
// layer slides past the box's sides, hence the clip.
function Scene() {
	const cards = [
		{ Icon: Image, look: "bg-poster-lilac" },
		{
			Icon: Play,
			look: "bg-poster-mint motion-safe:[animation-delay:1.5s]",
		},
		{
			Icon: AlignLeft,
			look: "bg-poster-coral motion-safe:[animation-delay:3s]",
		},
	];
	return (
		<div
			aria-hidden="true"
			className="relative h-44 w-full max-w-sm overflow-x-clip"
		>
			<div className="absolute inset-x-0 bottom-0 grid grid-cols-3 place-items-center">
				{cards.map(({ Icon, look }) => (
					<div
						key={look}
						className={`flex h-16 w-20 items-center justify-center rounded-2xl border-4 border-white text-white shadow-md motion-safe:animate-peek-lift ${look}`}
					>
						<Icon className="size-6" />
					</div>
				))}
			</div>
			<div className="absolute inset-x-0 top-0 flex justify-center motion-safe:animate-peek-walk">
				<div className="relative">
					<TroveMark className="size-20" />
					<SearchSticker className="absolute -right-6 bottom-0 size-12" />
				</div>
			</div>
		</div>
	);
}
