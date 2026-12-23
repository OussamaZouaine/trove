import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Pencil } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { renameCollection } from "#/server/collections";

// The collection page title, editable in place: a pencil swaps the heading for
// a small form. Same idea as the "New collection" tile, just for one field.
export function RenameCollection({ id, name }: { id: number; name: string }) {
	const router = useRouter();
	// CONCEPT: `useServerFn` wraps a server function so it works inside event
	// handlers and the router can handle redirects/errors it throws. In Next.js
	// you would call a Server Action directly.
	const rename = useServerFn(renameCollection);

	const [editing, setEditing] = useState(false);
	const [value, setValue] = useState(name);
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError("");
		// Nothing changed: just close, no request.
		if (value.trim() === name) {
			setEditing(false);
			return;
		}
		setSaving(true);
		try {
			await rename({ data: { id, name: value } });
			setEditing(false);
			// CONCEPT: `router.invalidate()` re-runs the route loaders, so the
			// heading (and the sidebar/list data) pick up the new name. Next.js
			// equivalent: `router.refresh()`.
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setSaving(false);
		}
	}

	if (!editing) {
		return (
			<div className="flex items-center gap-2">
				<h1 className="font-display text-3xl font-black tracking-tight">
					{name}
				</h1>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					aria-label="Rename collection"
					onClick={() => {
						// Start from the saved name, not a stale half-typed draft.
						setValue(name);
						setError("");
						setEditing(true);
					}}
				>
					<Pencil aria-hidden="true" />
				</Button>
			</div>
		);
	}

	return (
		<form onSubmit={handleSubmit} className="flex flex-col gap-2">
			<div className="flex flex-wrap items-center gap-2">
				<Input
					autoFocus
					value={value}
					onChange={(e) => setValue(e.target.value)}
					aria-label="Collection name"
					maxLength={60}
					className="h-10 w-72 max-w-full"
					onKeyDown={(e) => {
						if (e.key === "Escape") setEditing(false);
					}}
				/>
				<Button type="submit" disabled={saving}>
					{saving ? "Saving..." : "Save"}
				</Button>
				<Button
					type="button"
					variant="ghost"
					disabled={saving}
					onClick={() => setEditing(false)}
				>
					Cancel
				</Button>
			</div>
			{error && (
				<p role="alert" className="text-sm font-medium text-destructive">
					{error}
				</p>
			)}
		</form>
	);
}
