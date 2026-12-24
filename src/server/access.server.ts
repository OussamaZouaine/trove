// Who may get in and what they may do: invites, roles, blocking, the AI switch
// and allowance, and the owner's view of people. The admin queries only ever
// COUNT other people's rows: no titles, URLs or tags leave this file.
import {
	and,
	desc,
	eq,
	gte,
	isNull,
	lt,
	ne,
	or,
	type SQL,
	sql,
} from "drizzle-orm";
import { db } from "#/db/index.server";
import {
	account,
	aiUsage,
	appSettings,
	bookmarks,
	invites,
	session,
	user,
} from "#/db/schema.server";
import { AI_DAILY_LIMIT } from "#/lib/access";
import type { DayCount } from "#/lib/admin-stats";
import { UserError } from "./errors";

const SEEN_EVERY_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
// The charts show at most 12 weeks against the 12 before them.
const HISTORY_DAYS = 168;
const DEFAULT_LIMIT_KEY = "ai_daily_limit";

export const today = () => new Date().toISOString().slice(0, 10);
const normalize = (email: string) => email.trim().toLowerCase();

export async function getAccess(userId: string) {
	const [row] = await db
		.select({
			role: user.role,
			blocked: user.blocked,
			aiEnabled: user.aiEnabled,
			aiDailyLimit: user.aiDailyLimit,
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

export async function getDefaultLimit() {
	const [row] = await db
		.select({ value: appSettings.value })
		.from(appSettings)
		.where(eq(appSettings.key, DEFAULT_LIMIT_KEY));
	return row?.value ?? AI_DAILY_LIMIT;
}

export async function setDefaultLimit(limit: number) {
	await db
		.insert(appSettings)
		.values({ key: DEFAULT_LIMIT_KEY, value: limit })
		.onConflictDoUpdate({ target: appSettings.key, set: { value: limit } });
}

// Summaries this person may ask for today: their own number, or the default.
export async function dailyLimit(access: { aiDailyLimit: number | null }) {
	return access.aiDailyLimit ?? (await getDefaultLimit());
}

// Null puts them back on the default.
export async function setPersonLimit(userId: string, limit: number | null) {
	await db.update(user).set({ aiDailyLimit: limit }).where(eq(user.id, userId));
}

// Saves and summaries per person per UTC day, for the charts.
async function history() {
	const since = new Date(Date.now() - HISTORY_DAYS * DAY_MS);
	const perDay = (
		column: typeof bookmarks.createdAt | typeof bookmarks.enrichedAt,
	) => {
		const day = sql<string>`to_char(${column}, 'YYYY-MM-DD')`;
		return db
			.select({
				userId: bookmarks.userId,
				day,
				count: sql<number>`count(*)::int`,
			})
			.from(bookmarks)
			.where(and(gte(column, since), isNull(bookmarks.archivedAt)))
			.groupBy(bookmarks.userId, day);
	};
	const [saved, summarized] = await Promise.all([
		perDay(bookmarks.createdAt),
		// Never-summarized rows have a null date, which `gte` already drops.
		perDay(bookmarks.enrichedAt),
	]);
	const days = new Map<string, DayCount>();
	const at = (userId: string, day: string) => {
		const key = `${userId} ${day}`;
		const row = days.get(key) ?? { userId, day, saves: 0, summaries: 0 };
		days.set(key, row);
		return row;
	};
	for (const row of saved) at(row.userId, row.day).saves = row.count;
	for (const row of summarized) at(row.userId, row.day).summaries = row.count;
	return [...days.values()];
}

// What gets saved and what happens to it, everyone together. Each save lands in
// one "fate" only: let go wins over queued, queued over kept.
async function breakdown() {
	const active = sql`${bookmarks.archivedAt} is null`;
	const count = (when: SQL) =>
		sql<number>`(count(*) filter (where ${when}))::int`;
	const [row] = await db
		.select({
			videos: count(sql`${active} and ${bookmarks.kind} = 'youtube'`),
			links: count(
				sql`${active} and ${bookmarks.kind} is distinct from 'youtube'`,
			),
			letGo: count(sql`${bookmarks.archivedAt} is not null`),
			queued: count(sql`${active} and ${bookmarks.queuedAt} is not null`),
			kept: count(
				sql`${active} and ${bookmarks.queuedAt} is null and ${bookmarks.keptAt} is not null`,
			),
			rest: count(
				sql`${active} and ${bookmarks.queuedAt} is null and ${bookmarks.keptAt} is null`,
			),
		})
		.from(bookmarks);
	return row;
}

export async function adminOverview() {
	const [people, pending, days, mix, defaultLimit] = await Promise.all([
		db
			.select({
				id: user.id,
				name: user.name,
				email: user.email,
				role: user.role,
				blocked: user.blocked,
				aiEnabled: user.aiEnabled,
				aiDailyLimit: user.aiDailyLimit,
				createdAt: user.createdAt,
				lastSeenAt: user.lastSeenAt,
				saves: sql<number>`(select count(*)::int from ${bookmarks} where ${bookmarks.userId} = "user"."id" and ${bookmarks.archivedAt} is null)`,
				usedToday: sql<number>`coalesce((select ${aiUsage.count} from ${aiUsage} where ${aiUsage.userId} = "user"."id" and ${aiUsage.day} = ${today()}), 0)`,
			})
			.from(user)
			.orderBy(desc(sql`${user.role} = 'owner'`), user.createdAt),
		db.select().from(invites).orderBy(invites.createdAt),
		history(),
		breakdown(),
		getDefaultLimit(),
	]);
	return {
		people,
		invites: pending.map(({ email, createdAt }) => ({ email, createdAt })),
		days,
		mix,
		defaultLimit,
		today: today(),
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
	// The first insert of a day ignores `setWhere`, so 0 needs its own check.
	if (limit < 1) return false;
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
