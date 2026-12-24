// Who gets in: invites, blocking, account deletion and the AI limit. Runs with
// `pnpm test:isolation` against the same THROWAWAY database.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { eq, like } from "drizzle-orm";
import { db } from "#/db/index.server";
import { bookmarks, invites, session, user } from "#/db/schema.server";
import { AI_DAILY_LIMIT } from "#/lib/access";
import { auth } from "#/lib/auth.server";
import {
	addInvite,
	adminOverview,
	dailyLimit,
	deleteAccount,
	getAccess,
	getDefaultLimit,
	isInvited,
	makeOwner,
	setAiEnabled,
	setBlocked,
	setDefaultLimit,
	setPersonLimit,
	takeAiCredit,
} from "./access.server";
import { authenticateToken, createToken } from "./api-tokens.server";
import { enrichForUser } from "./enrich.server";

const { port } = new URL(process.env.DATABASE_URL ?? "postgres://x:1");
assert.equal(port, "5433", "point DATABASE_URL at the throwaway db on 5433");

const run = Date.now().toString(36);
const OWNER = `owner-${run}`;
const FRIEND = `friend-${run}`;
const email = (id: string) => `${id}@access.invalid`;

await db
	.insert(user)
	.values([OWNER, FRIEND].map((id) => ({ id, name: id, email: email(id) })));
await makeOwner(OWNER);
after(async () => {
	await db.delete(user).where(like(user.email, "%@access.invalid"));
	await db.delete(invites).where(like(invites.email, "%@access.invalid"));
	await db.$client.end();
});

const createUser = auth.options.databaseHooks.user.create.before;
const createSession = auth.options.databaseHooks.session.create.before;
const overHttp = {} as Parameters<typeof createUser>[1];
const signingUp = (address: string, emailVerified = true) =>
	createUser(
		{ email: address, emailVerified } as Parameters<typeof createUser>[0],
		overHttp,
	);

test("only an invited, verified address can create an account", async () => {
	const address = `new-${run}@access.invalid`;
	await assert.rejects(signingUp(address), /isn't invited/);
	await addInvite(` ${address.toUpperCase()} `);
	assert.equal(await isInvited(address), true);
	await signingUp(address);
	await assert.rejects(signingUp(address, false), /isn't invited/);
	await assert.rejects(addInvite(email(FRIEND)), /already has an account/);
});

test("blocking ends sessions, stops sign-in and the extension token", async () => {
	const { token } = await createToken(FRIEND, "friend's laptop");
	await db.insert(session).values({
		id: `s-${run}`,
		token: `s-${run}`,
		userId: FRIEND,
		expiresAt: new Date(Date.now() + 60_000),
		updatedAt: new Date(),
	});
	const request = new Request("http://x", {
		headers: { authorization: `Bearer ${token}` },
	});
	assert.equal((await authenticateToken(request))?.userId, FRIEND);

	await setBlocked(FRIEND, true);
	assert.equal(await authenticateToken(request), null);
	assert.equal(
		(await db.select().from(session).where(eq(session.userId, FRIEND))).length,
		0,
	);
	await assert.rejects(
		createSession({ userId: FRIEND } as Parameters<typeof createSession>[0]),
		/blocked/,
	);

	await setBlocked(FRIEND, false);
	assert.equal((await authenticateToken(request))?.userId, FRIEND);
});

test("AI is off until switched on, and stops at the daily limit", async () => {
	const [row] = await db
		.insert(bookmarks)
		.values({ url: `https://f-${run}.invalid/`, userId: FRIEND })
		.returning();
	assert.equal((await getAccess(FRIEND))?.aiEnabled, false);
	// No password account (like a Google sign-in): Settings hides the section.
	assert.equal((await getAccess(FRIEND))?.hasPassword, false);
	await assert.rejects(enrichForUser(FRIEND, row.id), /aren't switched on/);
	await setAiEnabled(FRIEND, true);

	const taken = await Promise.all(
		Array.from({ length: AI_DAILY_LIMIT + 5 }, () =>
			takeAiCredit(FRIEND, AI_DAILY_LIMIT),
		),
	);
	assert.equal(taken.filter(Boolean).length, AI_DAILY_LIMIT);
});

test("a person's own allowance wins over the default, and 0 stops them", async () => {
	const limitOf = async () => {
		const access = await getAccess(FRIEND);
		assert.ok(access);
		return dailyLimit(access);
	};
	await setDefaultLimit(12);
	assert.equal(await getDefaultLimit(), 12);
	assert.equal(await limitOf(), 12);
	await setPersonLimit(FRIEND, 0);
	assert.equal(await limitOf(), 0);
	// A fresh day: the very first insert must be refused too.
	assert.equal(await takeAiCredit(OWNER, 0), false);
	await setPersonLimit(FRIEND, null);
	await setDefaultLimit(AI_DAILY_LIMIT);
	assert.equal(await limitOf(), AI_DAILY_LIMIT);
});

test("the overview counts but never shows what was saved", async () => {
	const overview = await adminOverview();
	const friend = overview.people.find((person) => person.id === FRIEND);
	assert.equal(friend?.saves, 1);
	assert.equal(friend?.usedToday, AI_DAILY_LIMIT);
	const mine = overview.days.filter((day) => day.userId === FRIEND);
	assert.deepEqual(
		mine.map((day) => day.saves),
		[1],
	);
	assert.ok(!JSON.stringify(overview).includes(`f-${run}`));
});

test("the owner can't be blocked or deleted; others need the right email", async () => {
	await assert.rejects(setBlocked(OWNER, true), /can't be blocked/);
	await assert.rejects(deleteAccount(OWNER, email(OWNER)), /doesn't match/);
	await assert.rejects(deleteAccount(FRIEND, email(OWNER)), /doesn't match/);
	await deleteAccount(FRIEND, email(FRIEND));
	assert.equal(await getAccess(FRIEND), null);
	assert.equal(
		(await db.select().from(bookmarks).where(eq(bookmarks.userId, FRIEND)))
			.length,
		0,
	);
});
