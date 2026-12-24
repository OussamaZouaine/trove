// Reminders: a time on a bookmark (`remindAt`), and the browsers to notify
// (`push_subscriptions`). `reminders.ts` wraps these; the timer that sends due
// ones is `server-plugins/reminders.ts`.
import {
	and,
	asc,
	desc,
	eq,
	exists,
	isNotNull,
	isNull,
	lte,
	notInArray,
} from "drizzle-orm";
import { sendNotification } from "web-push";
import { db } from "#/db/index.server";
import { bookmarks, pushSubscriptions, user } from "#/db/schema.server";
import { getDomain } from "#/lib/domain";
import { UserError } from "./errors";
import { takeSlot } from "./rate-limit.server";

const MAX_DEVICES = 10;

// Without both keys the feature is off.
export function vapidKeys() {
	const publicKey = process.env.VAPID_PUBLIC_KEY;
	const privateKey = process.env.VAPID_PRIVATE_KEY;
	return publicKey && privateKey ? { publicKey, privateKey } : null;
}

export async function setReminder(userId: string, id: number, at: Date | null) {
	const [row] = await db
		.update(bookmarks)
		.set({ remindAt: at })
		.where(
			and(
				eq(bookmarks.id, id),
				eq(bookmarks.userId, userId),
				isNull(bookmarks.archivedAt),
			),
		)
		.returning({ id: bookmarks.id });
	if (!row) throw new UserError("That bookmark no longer exists");
}

export function listReminders(userId: string) {
	return db
		.select()
		.from(bookmarks)
		.where(
			and(
				eq(bookmarks.userId, userId),
				isNull(bookmarks.archivedAt),
				isNotNull(bookmarks.remindAt),
			),
		)
		.orderBy(asc(bookmarks.remindAt), asc(bookmarks.id));
}

export type Subscription = {
	endpoint: string;
	p256dh: string;
	auth: string;
};

const mine = (userId: string) => eq(pushSubscriptions.userId, userId);

export async function saveSubscription(userId: string, device: Subscription) {
	await db
		.insert(pushSubscriptions)
		.values({ ...device, userId })
		// The same browser, now signed in as someone else: it moves to them.
		.onConflictDoUpdate({
			target: pushSubscriptions.endpoint,
			set: { ...device, userId },
		});
	// Old browsers are dropped, so the list cannot grow without end.
	const newest = db
		.select({ id: pushSubscriptions.id })
		.from(pushSubscriptions)
		.where(mine(userId))
		.orderBy(desc(pushSubscriptions.id))
		.limit(MAX_DEVICES);
	await db
		.delete(pushSubscriptions)
		.where(and(mine(userId), notInArray(pushSubscriptions.id, newest)));
}

export async function removeSubscription(userId: string, endpoint: string) {
	await db
		.delete(pushSubscriptions)
		.where(and(mine(userId), eq(pushSubscriptions.endpoint, endpoint)));
}

type Message = { title: string; body: string; url: string; tag: string };

type Send = (device: Subscription, message: Message) => Promise<void>;

const sendPush: Send = async (device, message) => {
	const keys = vapidKeys();
	if (!keys) throw new Error("VAPID keys are not set");
	const appUrl = process.env.BETTER_AUTH_URL ?? "";
	await sendNotification(
		{
			endpoint: device.endpoint,
			keys: { p256dh: device.p256dh, auth: device.auth },
		},
		JSON.stringify(message),
		{
			// Who push services can contact about these messages.
			vapidDetails: {
				subject: appUrl.startsWith("https:")
					? appUrl
					: "mailto:admin@example.com",
				...keys,
			},
			// Kept for a browser that is closed now and opens within two days.
			TTL: 2 * 86_400,
			urgency: "high",
			timeout: 10_000,
		},
	);
};

// Sends one message to every browser of a person; how many took it.
async function notify(userId: string, message: Message, send: Send) {
	const devices = await db.select().from(pushSubscriptions).where(mine(userId));
	const results = await Promise.all(
		devices.map(async (device) => {
			try {
				await send(device, message);
				return true;
			} catch (error) {
				const status = (error as { statusCode?: number }).statusCode;
				// The browser unsubscribed: that address will never work again.
				if (status === 404 || status === 410) {
					await removeSubscription(userId, device.endpoint);
				} else {
					console.error("[push failed]", status ?? error);
				}
				return false;
			}
		}),
	);
	return results.filter(Boolean).length;
}

export async function sendTest(userId: string, send = sendPush) {
	takeSlot("testPush", userId);
	const sent = await notify(
		userId,
		{
			title: "Trove reminders work",
			body: "This is what a reminder looks like.",
			url: "/later",
			tag: "test",
		},
		send,
	);
	if (sent === 0) throw new UserError("The notification could not be sent");
}

// A reminder that reached no browser stays listed and is tried again.
export async function sendDueReminders(now = new Date(), send = sendPush) {
	const due = await db
		.select({
			id: bookmarks.id,
			userId: bookmarks.userId,
			url: bookmarks.url,
			title: bookmarks.title,
			remindAt: bookmarks.remindAt,
		})
		.from(bookmarks)
		.innerJoin(user, eq(user.id, bookmarks.userId))
		.where(
			and(
				lte(bookmarks.remindAt, now),
				isNull(bookmarks.archivedAt),
				eq(user.blocked, false),
				exists(
					db
						.select({ id: pushSubscriptions.id })
						.from(pushSubscriptions)
						.where(eq(pushSubscriptions.userId, bookmarks.userId)),
				),
			),
		)
		.orderBy(asc(bookmarks.remindAt))
		.limit(100);

	for (const row of due) {
		const own = and(eq(bookmarks.id, row.id), eq(bookmarks.userId, row.userId));
		// Claimed before sending, so two servers (the old and new one during a
		// deploy) cannot both send it.
		const [claimed] = await db
			.update(bookmarks)
			.set({ remindAt: null })
			.where(and(own, lte(bookmarks.remindAt, now)))
			.returning({ id: bookmarks.id });
		if (!claimed) continue;
		const sent = await notify(
			row.userId,
			{
				title: `Reminder: ${(row.title ?? row.url).slice(0, 200)}`,
				body: getDomain(row.url),
				// A push message has a small size limit.
				url: row.url.length <= 2000 ? row.url : "/later",
				tag: `bookmark-${row.id}`,
			},
			send,
		);
		if (sent === 0) {
			await db
				.update(bookmarks)
				.set({ remindAt: row.remindAt })
				.where(and(own, isNull(bookmarks.remindAt)));
		}
	}
}
