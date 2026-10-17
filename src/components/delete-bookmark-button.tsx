import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { deleteBookmark } from "#/server/bookmarks";

// Two-step delete: the trash icon first turns into "Delete? Yes / No", so a
// stray click can't remove a bookmark. We use an inline confirm instead of
// `window.confirm()` because that native dialog blocks the page, looks out of
// place, and cannot be styled.
export function DeleteBookmarkButton({ id }: { id: number }) {
	const router = useRouter();
	const remove = useServerFn(deleteBookmark);

	const [confirming, setConfirming] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [error, setError] = useState("");

	async function handleDelete() {
		setDeleting(true);
		setError("");
		try {
			await remove({ data: { id } });
			// Re-run the route loader so the card disappears. The card unmounts, so
			// we deliberately don't reset state afterwards.
			await router.invalidate();
		} catch {
			setError("Could not delete");
			setDeleting(false);
		}
	}

	if (!confirming) {
		return (
			<Button
				type="button"
				variant="secondary"
				size="icon-sm"
				className="bg-background/90 shadow-sm"
				aria-label="Delete bookmark"
				onClick={() => setConfirming(true)}
			>
				<Trash2 aria-hidden="true" />
			</Button>
		);
	}

	return (
		<div className="flex items-center gap-1 rounded-md bg-background/95 p-1 text-sm shadow-sm">
			<span className="px-1">{error || "Delete?"}</span>
			<Button
				type="button"
				variant="destructive"
				size="sm"
				disabled={deleting}
				onClick={handleDelete}
			>
				{deleting ? "Deleting..." : "Yes"}
			</Button>
			<Button
				type="button"
				variant="ghost"
				size="sm"
				disabled={deleting}
				onClick={() => {
					setConfirming(false);
					setError("");
				}}
			>
				No
			</Button>
		</div>
	);
}
