import { Bell, BellRing, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { menuRowClass } from "#/components/bookmark-actions";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { useReminder } from "#/hooks/use-reminder";
import { reminderLabel, reminderPresets } from "#/lib/reminders";

// The reminder row in a bookmark's menu, opening its own small popover (nested
// like the collection picker).
export function RemindMe({
	bookmarkId,
	remindAt,
}: {
	bookmarkId: number;
	remindAt: Date | null;
}) {
	const { busy, set } = useReminder();
	const [open, setOpen] = useState(false);
	const [custom, setCustom] = useState("");

	async function choose(at: Date | null) {
		if (await set(bookmarkId, at)) setOpen(false);
	}

	function submit(event: FormEvent) {
		event.preventDefault();
		// A `datetime-local` value has no zone: it means the visitor's own.
		void choose(new Date(custom));
	}

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				render={
					<Button type="button" variant="ghost" className={menuRowClass} />
				}
			>
				{remindAt ? (
					<BellRing aria-hidden="true" />
				) : (
					<Bell aria-hidden="true" />
				)}
				<span className="min-w-0 truncate">
					{remindAt ? reminderLabel(remindAt) : "Remind me"}
				</span>
			</PopoverTrigger>
			{/* Only built when open, so the times are counted from now. */}
			{open && (
				<PopoverContent align="end" className="w-64 gap-0.5 rounded-2xl p-1.5">
					{reminderPresets(new Date()).map((preset) => (
						<Button
							key={preset.label}
							type="button"
							variant="ghost"
							className={`${menuRowClass} justify-between`}
							disabled={busy}
							onClick={() => choose(preset.at)}
						>
							{preset.label}
							<span className="text-xs text-muted-foreground">
								{preset.at.toLocaleString("en-US", {
									weekday: "short",
									hour: "numeric",
								})}
							</span>
						</Button>
					))}
					<form onSubmit={submit} className="flex flex-col gap-1.5 p-1.5">
						<Input
							type="datetime-local"
							aria-label="Date and time"
							required
							value={custom}
							onChange={(event) => setCustom(event.target.value)}
							className="h-11 rounded-xl px-3"
						/>
						<Button type="submit" className="h-10" disabled={busy}>
							Set this time
						</Button>
					</form>
					{remindAt && (
						<Button
							type="button"
							variant="ghost"
							className={menuRowClass}
							disabled={busy}
							onClick={() => choose(null)}
						>
							<X aria-hidden="true" />
							Cancel reminder
						</Button>
					)}
				</PopoverContent>
			)}
		</Popover>
	);
}
