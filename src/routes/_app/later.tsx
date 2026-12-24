import { createFileRoute, Link } from "@tanstack/react-router";
import { cn } from "cn";
import { Check } from "lucide-react";
import { useState } from "react";
import { BookmarkRow } from "#/components/bookmark-row";
import { CatchScene, EmptyState } from "#/components/scenes";
import { Button, buttonVariants } from "#/components/ui/button";
import { useQueue } from "#/hooks/use-queue";
import { getQueue } from "#/server/queue";

// "What do I watch or read now?": the saves marked for later, newest first.
//
// CONCEPT: the route `loader` fetches before the page renders, on the server
// for a full load (like a server component's fetch in Next.js).
export const Route = createFileRoute("/_app/later")({
	loader: () => getQueue(),
	component: LaterPage,
});

function LaterPage() {
	const items = Route.useLoaderData();
	const { remove } = useQueue();
	const [busy, setBusy] = useState<number | null>(null);

	return (
		<div className="flex flex-col gap-6">
			<header className="flex flex-col gap-1.5">
				<h1 className="font-display text-3xl font-black tracking-tight">
					Later
				</h1>
				<p className="text-sm text-muted-foreground">
					{items.length === 1 ? "1 save" : `${items.length} saves`} to watch or
					read.
				</p>
			</header>
			{items.length === 0 ? (
				<EmptyState
					scene={<CatchScene />}
					title="Nothing waiting"
					text="Choose Watch later or Read later in a save's menu and it lands here."
				>
					<Link
						to="/"
						className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5")}
					>
						Go to your library
					</Link>
				</EmptyState>
			) : (
				<ul className="card-surface divide-y overflow-hidden">
					{items.map((bookmark) => (
						<li key={bookmark.id}>
							<BookmarkRow
								bookmark={bookmark}
								action={
									<Button
										type="button"
										variant="outline"
										disabled={busy === bookmark.id}
										aria-label={`Done with ${bookmark.title ?? bookmark.url}`}
										className="size-9 rounded-full p-0 sm:h-11 sm:w-auto sm:px-4"
										onClick={async () => {
											setBusy(bookmark.id);
											await remove(bookmark, true);
											setBusy(null);
										}}
									>
										<Check aria-hidden="true" />
										<span className="hidden sm:inline">Done</span>
									</Button>
								}
							/>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
