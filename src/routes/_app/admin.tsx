// The owner's page: invite friends, see how much each one uses Trove (counts
// only, never what they saved), switch AI on, block or delete them.
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Ban, Ellipsis, Trash2, Undo2, X } from "lucide-react";
import { type FormEvent, useState } from "react";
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
import { AI_DAILY_LIMIT } from "#/lib/access";
import {
	cancelInvite,
	deletePerson,
	getAdminOverview,
	invitePerson,
	setPersonAi,
	setPersonBlocked,
} from "#/server/access";

export const Route = createFileRoute("/_app/admin")({
	// Only spares a friend who types the URL an error page. The real check is
	// `ownerMiddleware` on every server function this page calls.
	beforeLoad: ({ context }) => {
		if (context.user.role !== "owner") throw redirect({ to: "/" });
	},
	loader: () => getAdminOverview(),
	component: AdminPage,
});

type Person = ReturnType<typeof Route.useLoaderData>["people"][number];

// Runs a server function, then reloads the page's data.
// CONCEPT: `router.invalidate()` re-runs the loaders (Next's `router.refresh()`).
function useAction() {
	const router = useRouter();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");

	async function run(action: () => Promise<unknown>) {
		setBusy(true);
		setError("");
		try {
			await action();
			await router.invalidate();
			return true;
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
			return false;
		} finally {
			setBusy(false);
		}
	}

	return { busy, error, run, clear: () => setError("") };
}

function ErrorText({ children }: { children: string }) {
	if (!children) return null;
	return (
		<p role="alert" className="text-sm font-medium text-destructive">
			{children}
		</p>
	);
}

function AdminPage() {
	const { totals, people, invites } = Route.useLoaderData();
	const stats = [
		["people", totals.people],
		["active in 7 days", totals.active],
		["saves", totals.saves],
		["AI summaries", totals.summaries],
	] as const;

	return (
		<div className="flex max-w-5xl flex-col gap-5">
			<h1 className="font-display text-3xl font-black tracking-tight">Admin</h1>

			<dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
				{stats.map(([label, value]) => (
					<div key={label} className="card-surface">
						<div className="flex flex-col-reverse p-3">
							<dt className="text-sm text-muted-foreground">{label}</dt>
							<dd className="font-display text-3xl font-black tabular-nums">
								{value.toLocaleString("en-US")}
							</dd>
						</div>
					</div>
				))}
			</dl>

			<InviteCard invites={invites} />

			<section className="card-surface">
				<div className="flex flex-col p-3 sm:p-4">
					<h2 className="font-display text-xl font-black">People</h2>
					<ul className="flex flex-col divide-y">
						{people.map((person) => (
							<PersonRow key={person.id} person={person} />
						))}
					</ul>
				</div>
			</section>
		</div>
	);
}

function InviteCard({ invites }: { invites: string[] }) {
	const invite = useServerFn(invitePerson);
	const cancel = useServerFn(cancelInvite);
	const { busy, error, run } = useAction();
	const [email, setEmail] = useState("");

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (await run(() => invite({ data: { email } }))) setEmail("");
	}

	return (
		<section className="card-surface">
			<div className="flex flex-col gap-3 p-3 sm:p-4">
				<div className="flex flex-col gap-0.5">
					<h2 className="font-display text-xl font-black">Invite a friend</h2>
					<p className="text-sm text-muted-foreground">
						Only invited Google addresses can create an account. No email is
						sent: tell them yourself.
					</p>
				</div>
				<form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
					<Label htmlFor="invite-email" className="sr-only">
						Friend's Google email
					</Label>
					<Input
						id="invite-email"
						type="email"
						required
						autoComplete="off"
						placeholder="friend@gmail.com"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						className="h-11 min-w-56 flex-1"
					/>
					<Button type="submit" disabled={busy} className="h-11 px-5">
						Invite
					</Button>
				</form>
				<ErrorText>{error}</ErrorText>
				{invites.length > 0 && (
					<div className="flex flex-wrap items-center gap-2">
						<span className="text-sm text-muted-foreground">Waiting:</span>
						{invites.map((address) => (
							<Button
								key={address}
								type="button"
								variant="outline"
								disabled={busy}
								onClick={() => run(() => cancel({ data: { email: address } }))}
								aria-label={`Cancel the invite for ${address}`}
								className="h-11 max-w-full px-4"
							>
								<span className="truncate">{address}</span>
								<X aria-hidden="true" />
							</Button>
						))}
					</div>
				)}
			</div>
		</section>
	);
}

// UTC and a fixed locale, so the server and the browser print the same text.
const day = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "UTC",
});

function PersonRow({ person }: { person: Person }) {
	const setAi = useServerFn(setPersonAi);
	const setBlocked = useServerFn(setPersonBlocked);
	const { busy, error, run } = useAction();
	const [menuOpen, setMenuOpen] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const owner = person.role === "owner";

	return (
		<li className="flex flex-wrap items-center gap-x-6 gap-y-3 py-3">
			<div className="min-w-0 flex-1 basis-56">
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
				<p className="truncate text-sm text-muted-foreground">{person.email}</p>
			</div>
			<dl className="grid grid-cols-[6.5rem_6.5rem_3rem] gap-4 text-sm">
				<Fact label="Joined" value={day.format(person.createdAt)} />
				<Fact
					label="Last seen"
					value={person.lastSeenAt ? day.format(person.lastSeenAt) : "Never"}
				/>
				<Fact label="Saves" value={person.saves.toLocaleString("en-US")} />
			</dl>
			<div className="flex w-32 items-center gap-2 text-sm">
				<Switch
					checked={person.aiEnabled}
					disabled={busy}
					onCheckedChange={(on) =>
						run(() => setAi({ data: { id: person.id, on } }))
					}
					aria-label={`AI summaries for ${person.name}`}
				/>
				<span className="text-muted-foreground tabular-nums">
					{person.aiEnabled && !owner
						? `${person.usedToday}/${AI_DAILY_LIMIT}`
						: "AI"}
				</span>
			</div>
			<div className="flex w-11 justify-end">
				{!owner && (
					<Popover open={menuOpen} onOpenChange={setMenuOpen}>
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
						<PopoverContent
							align="end"
							className="w-52 gap-0.5 rounded-2xl p-1.5"
						>
							<Button
								type="button"
								variant="ghost"
								disabled={busy}
								className={menuRowClass}
								onClick={async () => {
									setMenuOpen(false);
									await run(() =>
										setBlocked({
											data: { id: person.id, on: !person.blocked },
										}),
									);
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
									setMenuOpen(false);
									setDeleting(true);
								}}
							>
								<Trash2 aria-hidden="true" />
								Delete account
							</Button>
						</PopoverContent>
					</Popover>
				)}
			</div>
			{error && (
				<div className="basis-full">
					<ErrorText>{error}</ErrorText>
				</div>
			)}
			{deleting && (
				<DeletePersonDialog
					person={person}
					onClose={() => setDeleting(false)}
				/>
			)}
		</li>
	);
}

function Fact({ label, value }: { label: string; value: string }) {
	return (
		<div>
			<dt className="text-xs text-muted-foreground">{label}</dt>
			<dd className="whitespace-nowrap tabular-nums">{value}</dd>
		</div>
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
