// One card per person: their last two weeks, their AI allowance, and the menu
// to block or delete them.
import { useServerFn } from "@tanstack/react-start";
import { Ban, Ellipsis, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { menuRowClass } from "#/components/bookmark-actions";
import { StickerAlertContent } from "#/components/sticker-alert";
import { TrashSticker } from "#/components/stickers";
import { AlertDialog } from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { Switch } from "#/components/ui/switch";
import { type DayCount, lastDays } from "#/lib/admin-stats";
import {
	deletePerson,
	setPersonAi,
	setPersonAiLimit,
	setPersonBlocked,
} from "#/server/access";
import {
	AllowanceStepper,
	ErrorText,
	longDay,
	number,
	seriesColor,
	useAction,
} from "./shared";

export type Person = {
	id: string;
	name: string;
	email: string;
	role: "owner" | "member";
	blocked: boolean;
	aiEnabled: boolean;
	aiDailyLimit: number | null;
	createdAt: Date;
	lastSeenAt: Date | null;
	saves: number;
	usedToday: number;
};

export function PersonCard({
	person,
	index,
	days,
	today,
	defaultLimit,
}: {
	person: Person;
	index: number;
	days: DayCount[];
	today: string;
	defaultLimit: number;
}) {
	const setAi = useServerFn(setPersonAi);
	const setLimit = useServerFn(setPersonAiLimit);
	const setBlocked = useServerFn(setPersonBlocked);
	const { busy, error, run } = useAction();
	const owner = person.role === "owner";
	const color = seriesColor(index);
	const limit = person.aiDailyLimit ?? defaultLimit;

	const fortnight = lastDays(today, 14).map((day) => ({
		day,
		saves:
			days.find((d) => d.userId === person.id && d.day === day)?.saves ?? 0,
	}));
	const tallest = Math.max(1, ...fortnight.map((d) => d.saves));
	const recent = fortnight.reduce((sum, d) => sum + d.saves, 0);

	return (
		<li className="card-surface">
			<div className="flex h-full flex-col gap-4 p-3 sm:p-4">
				<div className="flex items-start gap-3">
					<span
						aria-hidden="true"
						className="flex size-11 shrink-0 items-center justify-center rounded-2xl font-display text-xl font-black uppercase"
						style={{
							background: `color-mix(in oklab, ${color} 30%, var(--card))`,
							boxShadow: `inset 0 -3px 0 ${color}`,
						}}
					>
						{person.name.trim().charAt(0)}
					</span>
					<div className="min-w-0 flex-1">
						<p className="flex flex-wrap items-center gap-2 font-semibold">
							<span className="truncate">{person.name}</span>
							{owner && (
								<span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand">
									owner
								</span>
							)}
							{person.blocked && (
								<span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-bold text-destructive">
									blocked
								</span>
							)}
						</p>
						<p className="truncate text-sm text-muted-foreground">
							{person.email}
						</p>
					</div>
					{!owner && (
						<PersonMenu
							person={person}
							busy={busy}
							onBlock={() =>
								run(() =>
									setBlocked({ data: { id: person.id, on: !person.blocked } }),
								)
							}
						/>
					)}
				</div>

				<div className="flex items-end justify-between gap-4">
					<div>
						<p className="font-display text-3xl font-black tabular-nums">
							{number(person.saves)}
						</p>
						<p className="text-xs text-muted-foreground">
							saves · {number(recent)} in 14 days
						</p>
					</div>
					<div aria-hidden="true" className="flex h-10 w-1/2 items-end gap-0.5">
						{fortnight.map((d) => (
							<span
								key={d.day}
								title={`${d.day}: ${d.saves}`}
								className="min-h-0.5 flex-1 rounded-t-sm"
								style={{
									height: `${(d.saves / tallest) * 100}%`,
									background: d.saves ? color : "var(--input)",
								}}
							/>
						))}
					</div>
				</div>

				<dl className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
					<div className="flex gap-1">
						<dt>Joined</dt>
						<dd className="text-foreground">
							{longDay.format(person.createdAt)}
						</dd>
					</div>
					<div className="flex gap-1">
						<dt>Last seen</dt>
						<dd className="text-foreground">
							{person.lastSeenAt ? longDay.format(person.lastSeenAt) : "Never"}
						</dd>
					</div>
				</dl>

				<div className="mt-auto flex flex-col gap-3 border-t pt-3">
					<div className="flex min-h-6 items-center justify-between gap-3 text-sm">
						<span className="text-muted-foreground tabular-nums">
							{!person.aiEnabled
								? "AI is off"
								: owner
									? "AI: no limit for you"
									: `AI today: ${person.usedToday} of ${limit}`}
						</span>
						<Switch
							checked={person.aiEnabled}
							disabled={busy}
							onCheckedChange={(on) =>
								run(() => setAi({ data: { id: person.id, on } }))
							}
							aria-label={`AI summaries for ${person.name}`}
						/>
					</div>
					{!owner && person.aiEnabled && (
						<>
							<div
								aria-hidden="true"
								className="h-2.5 overflow-hidden rounded-full bg-muted"
							>
								<div
									className="h-full rounded-full"
									style={{
										width: `${limit ? Math.min(100, (person.usedToday / limit) * 100) : 0}%`,
										background: color,
									}}
								/>
							</div>
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="text-sm">
									<p className="font-semibold">Allowance</p>
									{person.aiDailyLimit === null ? (
										<p className="text-xs text-muted-foreground">
											Following the default
										</p>
									) : (
										<Button
											type="button"
											variant="link"
											className="h-auto p-0 text-xs"
											onClick={() =>
												run(() =>
													setLimit({ data: { id: person.id, limit: null } }),
												)
											}
										>
											Use the default ({defaultLimit})
										</Button>
									)}
								</div>
								<AllowanceStepper
									value={limit}
									label={`${person.name}'s daily allowance`}
									onSave={(next) =>
										run(() =>
											setLimit({ data: { id: person.id, limit: next } }),
										)
									}
								/>
							</div>
						</>
					)}
					<ErrorText>{error}</ErrorText>
				</div>
			</div>
		</li>
	);
}

function PersonMenu({
	person,
	busy,
	onBlock,
}: {
	person: Person;
	busy: boolean;
	onBlock: () => void;
}) {
	const [open, setOpen] = useState(false);
	const [deleting, setDeleting] = useState(false);
	return (
		<>
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger
					render={
						<Button
							type="button"
							variant="secondary"
							size="icon-lg"
							className="size-11"
							aria-label={`Actions for ${person.name}`}
						/>
					}
				>
					<Ellipsis aria-hidden="true" />
				</PopoverTrigger>
				<PopoverContent align="end" className="w-52 gap-0.5 rounded-2xl p-1.5">
					<Button
						type="button"
						variant="ghost"
						disabled={busy}
						className={menuRowClass}
						onClick={() => {
							setOpen(false);
							onBlock();
						}}
					>
						{person.blocked ? (
							<Undo2 aria-hidden="true" />
						) : (
							<Ban aria-hidden="true" />
						)}
						{person.blocked ? "Unblock" : "Block"}
					</Button>
					<Button
						type="button"
						variant="ghost"
						className={`${menuRowClass} text-destructive`}
						onClick={() => {
							setOpen(false);
							setDeleting(true);
						}}
					>
						<Trash2 aria-hidden="true" />
						Delete account
					</Button>
				</PopoverContent>
			</Popover>
			{deleting && (
				<DeletePersonDialog
					person={person}
					onClose={() => setDeleting(false)}
				/>
			)}
		</>
	);
}

function DeletePersonDialog({
	person,
	onClose,
}: {
	person: Person;
	onClose: () => void;
}) {
	const remove = useServerFn(deletePerson);
	const { busy, error, run } = useAction();
	const [typed, setTyped] = useState("");

	return (
		<AlertDialog
			open
			onOpenChange={(open) => {
				if (!open && !busy) onClose();
			}}
		>
			<StickerAlertContent
				art={<TrashSticker className="size-24 -rotate-6" />}
				title={`Delete ${person.name}?`}
				description={`Their account and all ${person.saves} saves are removed. This can't be undone.`}
				error={error}
				busy={busy}
				confirmLabel={busy ? "Deleting..." : "Delete account"}
				confirmDisabled={typed.trim().toLowerCase() !== person.email}
				onConfirm={async () => {
					if (
						await run(() => remove({ data: { id: person.id, email: typed } }))
					)
						onClose();
				}}
			>
				<div className="flex flex-col gap-2">
					<Label htmlFor="delete-person" className="justify-center break-all">
						Type {person.email} to confirm
					</Label>
					<Input
						id="delete-person"
						value={typed}
						onChange={(e) => setTyped(e.target.value)}
						autoComplete="off"
						autoCapitalize="off"
						spellCheck={false}
						className="h-12 rounded-full text-center"
					/>
				</div>
			</StickerAlertContent>
		</AlertDialog>
	);
}
