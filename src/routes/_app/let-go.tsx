import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { cn } from "cn";
import { Undo2 } from "lucide-react";
import { useState } from "react";
import { BinScene, EmptyState } from "#/components/scenes";
import { Button, buttonVariants } from "#/components/ui/button";
import { getDomain } from "#/lib/domain";
import { getLetGo, restoreBookmark } from "#/server/dig";

// The links let go in the Daily Dig. Nothing here is deleted; Restore puts one
// back on the board.
export const Route = createFileRoute("/_app/let-go")({
	loader: () => getLetGo(),
	component: LetGoPage,
});

function LetGoPage() {
	const { items, total } = Route.useLoaderData();
	const router = useRouter();
	const [busy, setBusy] = useState<number | null>(null);
	const [error, setError] = useState("");

	async function restore(id: number) {
		setBusy(id);
		setError("");
		try {
			await restoreBookmark({ data: { id } });
			await router.invalidate();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "That didn't work");
		} finally {
			setBusy(null);
		}
	}

	return (
		<div className="flex flex-col gap-6">
			<header className="flex flex-col gap-1.5">
				<h1 className="font-display text-3xl font-black tracking-tight">
					Let go
				</h1>
				<p className="text-sm text-muted-foreground">
					{total > items.length
						? `The newest ${items.length} of ${total}. Nothing here is deleted.`
						: "Hidden from your library, not deleted."}
				</p>
			</header>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
			{items.length === 0 ? (
				<EmptyState
					scene={<BinScene />}
					title="Nothing let go"
					text="Saves you let go in the Daily dig wait here, ready to come back."
				>
					<Link
						to="/dig"
						className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5")}
					>
						Go to the Daily dig
					</Link>
				</EmptyState>
			) : (
				<ul className="card-surface divide-y">
					{items.map((bookmark) => (
						<li
							key={bookmark.id}
							className="flex items-center gap-3 px-3 py-2.5"
						>
							<a
								href={bookmark.url}
								target="_blank"
								rel="noopener noreferrer"
								className="flex min-w-0 flex-1 flex-col hover:text-brand"
							>
								<span className="truncate font-semibold">
									{bookmark.title ?? bookmark.url}
								</span>
								<span className="truncate text-xs text-muted-foreground">
									{getDomain(bookmark.url)}
								</span>
							</a>
							<Button
								type="button"
								variant="outline"
								disabled={busy === bookmark.id}
								onClick={() => restore(bookmark.id)}
							>
								<Undo2 aria-hidden="true" />
								Restore
							</Button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
