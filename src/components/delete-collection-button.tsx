import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { deleteCollection } from "#/server/collections";

// Same two-step inline confirm as DeleteBookmarkButton. The message says what
// really happens: the bookmarks inside are kept (the foreign key is
// `ON DELETE SET NULL`), only the grouping goes away.
export function DeleteCollectionButton({ id }: { id: number }) {
	const router = useRouter();
	const remove = useServerFn(deleteCollection);

	const [confirming, setConfirming] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [error, setError] = useState("");

	async function handleDelete() {
		setDeleting(true);
		setError("");
		try {
			await remove({ data: { id } });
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
				aria-label="Delete collection"
				onClick={() => setConfirming(true)}
			>
				<Trash2 aria-hidden="true" />
			</Button>
		);
	}

	return (
		<div className="flex items-center gap-1 rounded-md bg-background/95 p-1 text-sm shadow-sm">
			<span className="px-1">{error || "Delete? Links are kept."}</span>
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
