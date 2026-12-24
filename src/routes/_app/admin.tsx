// The owner's page: what the house is up to, AI spending, and each person with
// their switches. Counts only, never what anyone saved. The cards live in
// `components/admin/`.
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Activity } from "#/components/admin/activity";
import { AiFuel, Heatmap, SaveMix } from "#/components/admin/house";
import { InviteCard } from "#/components/admin/invite-card";
import { PersonCard } from "#/components/admin/people";
import { getAdminOverview } from "#/server/access";

export const Route = createFileRoute("/_app/admin")({
	// Only spares a friend who types the URL an error page. The real check is
	// `ownerMiddleware` on every server function this page calls.
	beforeLoad: ({ context }) => {
		if (context.user.role !== "owner") throw redirect({ to: "/" });
	},
	loader: () => getAdminOverview(),
	component: AdminPage,
});

function AdminPage() {
	const { people, invites, days, mix, defaultLimit, today } =
		Route.useLoaderData();
	// Who can spend the key besides the owner, and how much they have today.
	const friends = people.filter(
		(p) => p.role !== "owner" && p.aiEnabled && !p.blocked,
	);
	const used = friends.reduce((sum, p) => sum + p.usedToday, 0);
	const capacity = friends.reduce(
		// A lowered allowance must not show more used than there is.
		(sum, p) => sum + Math.max(p.usedToday, p.aiDailyLimit ?? defaultLimit),
		0,
	);

	return (
		<div className="flex max-w-6xl flex-col gap-4">
			<h1 className="font-display text-3xl font-black tracking-tight">Admin</h1>

			<Activity days={days} today={today} people={people} />

			<div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
				<AiFuel used={used} capacity={capacity} defaultLimit={defaultLimit} />
				<SaveMix mix={mix} />
				<Heatmap days={days} today={today} />
			</div>

			<h2 className="mt-2 font-display text-2xl font-black">People</h2>
			<ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
				{people.map((person, index) => (
					<PersonCard
						key={person.id}
						person={person}
						index={index}
						days={days}
						today={today}
						defaultLimit={defaultLimit}
					/>
				))}
			</ul>

			<InviteCard invites={invites} today={today} />
		</div>
	);
}
