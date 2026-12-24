import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { EmptyState, LookingScene } from "#/components/scenes";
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
		<EmptyState
			scene={<LookingScene />}
			title={
				query ? (
					<>
						No{" "}
						<mark className="inline-block max-w-full -rotate-2 rounded-xl bg-poster-butter px-2.5 break-all text-poster-ink">
							{query}
						</mark>{" "}
						in here
					</>
				) : (
					"Nothing matches those filters"
				)
			}
			text={
				hidden > 0
					? `I looked under every card. But ${hidden} ${otherKind}${hidden === 1 ? " matches" : "s match"} if you stop filtering by ${kind === "video" ? "Videos" : "Links"}.`
					: query
						? "I looked under every card. Try fewer words, or paste a link above to save it."
						: "I looked under every card."
			}
		>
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
		</EmptyState>
	);
}
