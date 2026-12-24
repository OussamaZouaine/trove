import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { EmptyState, LookingScene } from "#/components/scenes";
import { buttonVariants } from "#/components/ui/button";

// CONCEPT: the router's `defaultNotFoundComponent` draws this for an unknown
// address and for any loader that throws `notFound()` (like Next's
// `not-found.tsx`).
export function NotFound() {
	return (
		<EmptyState
			scene={<LookingScene />}
			title="Nothing here"
			text="This page doesn't exist, or what was on it has been deleted."
		>
			<Link to="/" className={cn(buttonVariants(), "h-11 px-5 font-semibold")}>
				Back to all saved
			</Link>
		</EmptyState>
	);
}
