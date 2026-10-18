import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { createCollection } from "#/server/collections";

// "Name your collection" in a dialog. `children` is whatever should open it: the
// header's "New collection" button and the dashed tile on the Collections page
// both use this one component, so the rules (60 characters, no duplicate names)
// and the messages are the same wherever it is opened from.
export function NewCollectionDialog({ children }: { children: ReactNode }) {
	const router = useRouter();
	const create = useServerFn(createCollection);
	const [open, setOpen] = useState(false);
	const [name, setName] = useState("");
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError("");
		setSaving(true);
		try {
			await create({ data: { name } });
			setOpen(false);
			// Reloads the Collections page and the layout's collection list, so
			// the new one is in every "Move to..." picker straight away.
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
		} finally {
			setSaving(false);
		}
	}

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (saving) return;
				setOpen(next);
				// Start from a clean form every time it opens.
				setName("");
				setError("");
			}}
		>
			<DialogTrigger asChild>{children}</DialogTrigger>
			<DialogContent className="sm:max-w-md">
				<form onSubmit={handleSubmit} className="flex flex-col gap-4">
					<DialogHeader>
						<DialogTitle>New collection</DialogTitle>
						<DialogDescription>
							Start with a name. You can add links to it later.
						</DialogDescription>
					</DialogHeader>
					<div className="flex flex-col gap-2">
						<Label htmlFor="collection-name">Name</Label>
						<Input
							id="collection-name"
							value={name}
							onChange={(e) => setName(e.target.value)}
							maxLength={60}
							autoComplete="off"
							// The dialog opened because the user asked for it: focus goes
							// straight into the field.
							autoFocus
							className="h-11 rounded-lg"
						/>
						{error && (
							<p role="alert" className="text-sm font-medium text-destructive">
								{error}
							</p>
						)}
					</div>
					<DialogFooter>
						<Button
							type="button"
							variant="ghost"
							disabled={saving}
							onClick={() => setOpen(false)}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={saving || !name.trim()}>
							{saving ? "Creating..." : "Create"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
