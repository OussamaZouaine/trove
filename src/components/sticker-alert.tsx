import type { ReactNode } from "react";
import {
	bannerDialogClass,
	DialogBanner,
	dialogTitleClass,
} from "#/components/dialog-banner";
import {
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";

// The body of every "are you sure?" dialog. The caller owns the `AlertDialog`
// (open state, trigger); this draws what is inside it.
export function StickerAlertContent({
	art,
	title,
	description,
	children,
	error,
	busy,
	confirmLabel,
	confirmDisabled = false,
	onConfirm,
}: {
	art: ReactNode;
	title: string;
	description: string;
	// Anything between the question and the buttons.
	children?: ReactNode;
	error: string;
	// While true both buttons are locked.
	busy: boolean;
	confirmLabel: string;
	confirmDisabled?: boolean;
	onConfirm: () => void;
}) {
	return (
		<AlertDialogContent
			className={`${bannerDialogClass} data-[size=default]:sm:max-w-sm`}
		>
			<DialogBanner className="bg-danger-soft">{art}</DialogBanner>
			<div className="flex min-w-0 flex-col gap-4 p-6">
				<div className="flex flex-col gap-1.5 text-center">
					<AlertDialogTitle className={dialogTitleClass}>
						{title}
					</AlertDialogTitle>
					<AlertDialogDescription>{description}</AlertDialogDescription>
				</div>
				{children}
				{error && (
					<p
						role="alert"
						className="text-center text-sm font-medium text-destructive"
					>
						{error}
					</p>
				)}
				<div className="flex gap-2">
					<AlertDialogCancel
						disabled={busy}
						className="h-12 flex-1 rounded-full text-base font-bold"
					>
						Cancel
					</AlertDialogCancel>
					{/* UI SDK buttons don't close the dialog on click, so the caller
					    closes it only once the request succeeds. */}
					<Button
						type="button"
						variant="destructive"
						disabled={busy || confirmDisabled}
						onClick={onConfirm}
						className="h-12 flex-1 rounded-full text-base font-bold"
					>
						{confirmLabel}
					</Button>
				</div>
			</div>
		</AlertDialogContent>
	);
}
