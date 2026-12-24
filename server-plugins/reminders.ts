// CONCEPT: a Nitro plugin runs once when the server starts (Next.js:
// `instrumentation.ts`). The app is one always-on server, so a timer is enough
// to send due reminders: no cron job.
import { definePlugin } from "nitro";
import {
	sendDueReminders,
	vapidKeys,
} from "../src/server/reminders.server";

export default definePlugin((app) => {
	if (!vapidKeys()) return;
	let running = false;
	const timer = setInterval(async () => {
		if (running) return;
		running = true;
		try {
			await sendDueReminders();
		} catch (error) {
			console.error("[reminders failed]", error);
		} finally {
			running = false;
		}
	}, 60_000);
	app.hooks.hook("close", () => clearInterval(timer));
});
