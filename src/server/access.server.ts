// Who may get in and what they may do: invites, roles, blocking, the AI switch,
// and the owner's view of people. The admin queries only ever COUNT other
// people's rows: no titles, URLs or tags leave this file.
import { and, desc, eq, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db } from "#/db/index.server";
import {
	account,
	aiUsage,
	bookmarks,
	invites,
	session,
	user,
} from "#/db/schema.server";
import { UserError } from "./errors";

const SEEN_EVERY_MS = 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export const today = () => new Date().toISOString().slice(0, 10);
const normalize = (email: string) => email.trim().toLowerCase();

export async function getAccess(userId: string) {
	const [row] = await db
		.select({
			role: user.role,
			blocked: user.blocked,
			aiEnabled: user.aiEnabled,
			// Google-only accounts have no password to change.
			hasPassword: sql<boolean>`exists(select 1 from ${account} where ${account.userId} = "user"."id" and ${account.providerId} = 'credential')`,
		})
		.from(user)
		.where(eq(user.id, userId));
	return row ?? null;
}

// Written at most hourly, so ordinary browsing doesn't update a row per request.
export async function markSeen(userId: string) {
	await db
		.update(user)
		.set({ lastSeenAt: new Date() })
		.where(
			and(
				eq(user.id, userId),
				or(
					isNull(user.lastSeenAt),
					lt(user.lastSeenAt, new Date(Date.now() - SEEN_EVERY_MS)),
				),
			),
		);
}

export async function makeOwner(userId: string) {
	await db
		.update(user)
		.set({ role: "owner", aiEnabled: true })
		.where(eq(user.id, userId));
}

export async function isInvited(email: string) {
	const [row] = await db
		.select({ email: invites.email })
		.from(invites)
		.where(eq(invites.email, normalize(email)));
	return Boolean(row);
}

export async function removeInvite(email: string) {
	await db.delete(invites).where(eq(invites.email, normalize(email)));
}

export async function addInvite(email: string) {
	const address = normalize(email);
	const [existing] = await db
		.select({ id: user.id })
		.from(user)
		.where(eq(user.email, address));
	if (existing) throw new UserError("That person already has an account");
	await db.insert(invites).values({ email: address }).onConflictDoNothing();
}

export async function adminOverview() {
	const [people, pending] = await Promise.all([
		db
			.select({
				id: user.id,
				name: user.name,
				email: user.email,
				role: user.role,
				blocked: user.blocked,
				aiEnabled: user.aiEnabled,
				createdAt: user.createdAt,
				lastSeenAt: user.lastSeenAt,
				saves: sql<number>`(select count(*)::int from ${bookmarks} where ${bookmarks.userId} = "user"."id" and ${bookmarks.archivedAt} is null)`,
				summaries: sql<number>`(select count(*)::int from ${bookmarks} where ${bookmarks.userId} = "user"."id" and ${bookmarks.archivedAt} is null and ${bookmarks.enrichStatus} = 'done')`,
				usedToday: sql<number>`coalesce((select ${aiUsage.count} from ${aiUsage} where ${aiUsage.userId} = "user"."id" and ${aiUsage.day} = ${today()}), 0)`,
			})
			.from(user)
			.orderBy(desc(sql`${user.role} = 'owner'`), user.createdAt),
		db.select().from(invites).orderBy(invites.createdAt),
	]);
	const weekAgo = Date.now() - WEEK_MS;
	return {
		people,
		invites: pending.map((invite) => invite.email),
		totals: {
			people: people.length,
			active: people.filter((p) => (p.lastSeenAt?.getTime() ?? 0) > weekAgo)
				.length,
			saves: people.reduce((sum, p) => sum + p.saves, 0),
			summaries: people.reduce((sum, p) => sum + p.summaries, 0),
		},
	};
}

export async function setAiEnabled(userId: string, enabled: boolean) {
	await db.update(user).set({ aiEnabled: enabled }).where(eq(user.id, userId));
}

// The owner can't be blocked or deleted, by themself or anyone.
const notOwner = (userId: string) =>
	and(eq(user.id, userId), ne(user.role, "owner"));

export async function setBlocked(userId: string, blocked: boolean) {
	await db.transaction(async (tx) => {
		const [row] = await tx
			.update(user)
			.set({ blocked })
			.where(notOwner(userId))
			.returning({ id: user.id });
		if (!row) throw new UserError("That account can't be blocked");
		if (blocked) await tx.delete(session).where(eq(session.userId, userId));
	});
}

// Removes the account and, through the cascades, everything it owns.
// `typedEmail` must match: the same check for the admin and for self-delete.
export async function deleteAccount(userId: string, typedEmail: string) {
	const [row] = await db
		.delete(user)
		.where(and(notOwner(userId), eq(user.email, normalize(typedEmail))))
		.returning({ email: user.email });
	if (!row) throw new UserError("The email doesn't match");
	await removeInvite(row.email);
}

// Counts one summary against today's limit, atomically, so parallel clicks
// can't slip past it. False once the limit is used up.
export async function takeAiCredit(userId: string, limit: number) {
	const [row] = await db
		.insert(aiUsage)
		.values({ userId, day: today(), count: 1 })
		.onConflictDoUpdate({
			target: [aiUsage.userId, aiUsage.day],
			set: { count: sql`${aiUsage.count} + 1` },
			setWhere: lt(aiUsage.count, limit),
		})
		.returning({ count: aiUsage.count });
	return Boolean(row);
}
