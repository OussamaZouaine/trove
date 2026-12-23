import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check } from "lucide-react";
import { type FormEvent, type ReactElement, useState } from "react";
import {
	bannerDialogClass,
	DialogBanner,
	dialogTitleClass,
} from "#/components/dialog-banner";
import { FolderSticker } from "#/components/stickers";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	FOLDER_COLORS,
	type FolderColorId,
	folderColor,
} from "#/lib/folder-colors";
import { createCollection, renameCollection } from "#/server/collections";

type Existing = { id: number; name: string; color: string | null };

// The header button, the sidebar and the Collections page all open this one, so
// the rules (60 characters, no duplicate names) are the same everywhere.
// Without a button (the command palette) the caller controls `open`.
export function NewCollectionDialog(props: {
	children?: ReactElement;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}) {
	return <CollectionDialog {...props} />;
}

export function EditCollectionDialog({
	collection,
	children,
}: {
	collection: Existing;
	children: ReactElement;
}) {
	return (
		<CollectionDialog collection={collection}>{children}</CollectionDialog>
	);
}

function CollectionDialog({
	collection,
	children,
	open: controlled,
	onOpenChange,
}: {
	collection?: Existing;
	children?: ReactElement;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}) {
	const router = useRouter();
	// CONCEPT: `useServerFn` wraps a server function so it works inside event
	// handlers and the router can handle redirects it throws. In Next.js you
	// would call a Server Action directly.
	const create = useServerFn(createCollection);
	const update = useServerFn(renameCollection);
	const [own, setOwn] = useState(false);
	const open = controlled ?? own;
	const setOpen = (next: boolean) => {
		setOwn(next);
		onOpenChange?.(next);
	};
	const [name, setName] = useState("");
	const [color, setColor] = useState<FolderColorId>("butter");
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);
	const { front } = folderColor(color);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError("");
		setSaving(true);
		try {
			if (collection) {
				await update({ data: { id: collection.id, name, color } });
			} else {
				await create({ data: { name, color } });
			}
			setOpen(false);
			// CONCEPT: `router.invalidate()` re-runs the route loaders, so the
			// sidebar, pickers and pages see the change. Next.js: `router.refresh()`.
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
				// Start from the saved values every time, not a half-typed draft.
				setName(collection?.name ?? "");
				setColor(
					collection
						? folderColor(collection.color, collection.id).id
						: "butter",
				);
				setError("");
			}}
		>
			{children && <DialogTrigger render={children} />}
			<DialogContent className={bannerDialogClass}>
				<form onSubmit={handleSubmit} className="flex flex-col">
					{/* The folder being made, in the picked colour. */}
					<DialogBanner style={{ backgroundColor: `${front}38` }}>
						<FolderSticker color={color} className="size-28 -rotate-6" />
					</DialogBanner>
					<div className="flex flex-col gap-5 p-6">
						<div className="flex flex-col gap-1 text-center">
							<DialogTitle className={dialogTitleClass}>
								{collection ? "Edit collection" : "New collection"}
							</DialogTitle>
							<DialogDescription>
								{collection
									? "Change its name or its colour."
									: "Give it a name and a colour."}
							</DialogDescription>
						</div>
						<div className="flex flex-col gap-2">
							<Label htmlFor="collection-name" className="sr-only">
								Name
							</Label>
							<Input
								id="collection-name"
								value={name}
								onChange={(e) => setName(e.target.value)}
								placeholder="Name your folder…"
								maxLength={60}
								autoComplete="off"
								// The dialog opened because the user asked for it: focus
								// goes straight into the field.
								autoFocus
								className="h-12 rounded-full px-5 text-center text-base font-semibold"
							/>
							{error && (
								<p
									role="alert"
									className="text-center text-sm font-medium text-destructive"
								>
									{error}
								</p>
							)}
						</div>
						{/* Native radios: arrow keys and screen readers work for free. */}
						<fieldset className="flex justify-center gap-1">
							<legend className="sr-only">Folder colour</legend>
							{FOLDER_COLORS.map((option) => (
								<label
									key={option.id}
									title={option.label}
									className="relative flex size-11 cursor-pointer items-center justify-center rounded-full"
								>
									<input
										type="radio"
										name="color"
										value={option.id}
										checked={color === option.id}
										onChange={() => setColor(option.id)}
										aria-label={option.label}
										className="peer sr-only"
									/>
									<span
										className="flex size-8 items-center justify-center rounded-full text-poster-ink ring-offset-2 ring-offset-popover transition-transform peer-checked:scale-110 peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring motion-reduce:transition-none"
										style={{ backgroundColor: option.front }}
									>
										{color === option.id && (
											<Check className="size-4" aria-hidden="true" />
										)}
									</span>
								</label>
							))}
						</fieldset>
						<Button
							type="submit"
							disabled={saving || !name.trim()}
							className="h-12 rounded-full text-base font-bold"
						>
							{collection
								? saving
									? "Saving..."
									: "Save changes"
								: saving
									? "Creating..."
									: "Create collection"}
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
