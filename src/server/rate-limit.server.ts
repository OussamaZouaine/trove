// A per-user cap on the actions that cost the server real work (fetching a
// page, parsing an import file), so one account or a leaked extension token
// cannot keep it busy. Counts live in memory, which is enough for one server
// and resets on a restart, like Better Auth's sign-in limit.
import { UserError } from "./errors";

// Its own class so the extension's routes can answer 429 instead of 400.
export class RateLimitError extends UserError {}

const limits = {
	save: { max: 30, windowMs: 60_000 },
	// Stashing saves one tab per call, so a whole window has to fit.
	stash: { max: 300, windowMs: 10 * 60_000 },
	stashPlan: { max: 10, windowMs: 10 * 60_000 },
	// Queueing fetches the page to learn its length.
	measure: { max: 30, windowMs: 60_000 },
	// Following reads the site to find its feed.
	follow: { max: 20, windowMs: 10 * 60_000 },
	// A review and then the import itself are two calls.
	import: { max: 10, windowMs: 10 * 60_000 },
	testPush: { max: 5, windowMs: 60_000 },
};

const calls = new Map<string, number[]>();

// Counts this call, or throws if the user already used up the window. `now` is
// only passed by the test.
export function takeSlot(
	action: keyof typeof limits,
	userId: string,
	now = Date.now(),
) {
	const { max, windowMs } = limits[action];
	const key = `${action}:${userId}`;
	const recent = (calls.get(key) ?? []).filter((at) => now - at < windowMs);
	if (recent.length >= max) {
		throw new RateLimitError("Too many at once. Try again in a few minutes.");
	}
	calls.set(key, [...recent, now]);
}
