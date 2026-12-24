// Invite a friend, and the tickets of those who haven't signed in yet.
import { useServerFn } from "@tanstack/react-start";
import { Ticket, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { cancelInvite, invitePerson } from "#/server/access";
import { cardTitle, ErrorText, useAction } from "./shared";

type Invite = { email: string; createdAt: Date };

function waiting(since: Date, today: string) {
	const days = Math.round(
		(Date.parse(today) - Date.parse(since.toISOString().slice(0, 10))) /
			(24 * 60 * 60 * 1000),
	);
	if (days < 1) return "invited today";
	return `waiting ${days} ${days === 1 ? "day" : "days"}`;
}

export function InviteCard({
	invites,
	today,
}: {
	invites: Invite[];
	today: string;
}) {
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
					<h2 className={cardTitle}>Invite a friend</h2>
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
					<ul className="flex flex-wrap gap-2">
						{invites.map((ticket) => (
							<li
								key={ticket.email}
								className="flex max-w-full items-center gap-2.5 rounded-2xl border-2 border-dashed border-input py-1 pr-1 pl-3"
							>
								<Ticket aria-hidden="true" className="size-5 shrink-0" />
								<span className="min-w-0">
									<span className="block truncate text-sm font-semibold">
										{ticket.email}
									</span>
									<span className="block text-xs text-muted-foreground">
										{waiting(ticket.createdAt, today)}
									</span>
								</span>
								<Button
									type="button"
									variant="ghost"
									size="icon-lg"
									className="size-11"
									disabled={busy}
									onClick={() =>
										run(() => cancel({ data: { email: ticket.email } }))
									}
									aria-label={`Cancel the invite for ${ticket.email}`}
								>
									<X aria-hidden="true" />
								</Button>
							</li>
						))}
					</ul>
				)}
			</div>
		</section>
	);
}
