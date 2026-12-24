// What goes into one day's edition. Pure, so it is tested without a database.
//
// An entry is a key like "new:12": the section, then the id of the feed item
// (new) or bookmark (lead, later, vault).

export const BUDGETS = [15, 30, 60] as const;
export type Budget = (typeof BUDGETS)[number];
export const DEFAULT_BUDGET: Budget = 30;

export type Section = "lead" | "new" | "later" | "vault";

export function parseKey(key: string) {
	const [section, id] = key.split(":");
	return { section: section as Section, id: Number(id) };
}

// The next unfinished entry after `key`, wrapping round; null when there is no
// other one.
export function nextOpen(
	entries: { key: string; done: boolean }[],
	key: string,
) {
	const at = entries.findIndex((entry) => entry.key === key);
	const rest = [...entries.slice(at + 1), ...entries.slice(0, at + 1)];
	return rest.find((entry) => !entry.done && entry.key !== key)?.key ?? null;
}

// Assumed length of something nobody could measure.
export const UNKNOWN_SECONDS = 300;
const MAX_NEW = 6;
const MAX_PER_FOLLOW = 2;
const MAX_LATER = 2;

type Candidate = { id: number; seconds: number | null };

export type Candidates = {
	// A half-watched video; `seconds` is what is left of it.
	lead?: Candidate;
	// Newest first.
	fresh: (Candidate & { followId: number })[];
	later: Candidate[];
	// Today's Dig cards; one goes in. It takes seconds to decide, so it costs
	// no time.
	vault?: number[];
};

// Fills the time budget: the video you were watching, one save from the pile
// (so a busy subscription list never crowds it out), new items, then more pile.
// `done` entries stay and count against the budget, for when it changes mid-day.
export function composeEdition(
	{ lead, fresh, later, vault }: Candidates,
	minutes: number,
	done: {
		key: string;
		seconds: number | null;
		followId?: number | null;
	}[] = [],
): string[] {
	const keys = done.map((entry) => entry.key);
	const budget = minutes * 60;
	let used = done.reduce(
		(sum, entry) => sum + (entry.seconds ?? UNKNOWN_SECONDS),
		0,
	);
	let picked = 0;

	const add = (section: Section, item: Candidate) => {
		const cost = item.seconds ?? UNKNOWN_SECONDS;
		// The first pick goes in however long it is: better than an empty page.
		if (used + cost > budget && (picked > 0 || done.length > 0)) return false;
		keys.push(`${section}:${item.id}`);
		used += cost;
		picked += 1;
		return true;
	};
	const has = (section: Section) =>
		keys.filter((key) => parseKey(key).section === section).length;
	// Feed item ids and bookmark ids are separate, so "taken" is per kind.
	const saveTaken = (id: number) =>
		keys.some((key) => key === `lead:${id}` || key === `later:${id}`);

	if (lead && !has("lead") && !saveTaken(lead.id)) add("lead", lead);

	const addLater = (limit: number) => {
		for (const item of later) {
			if (has("later") >= limit) return;
			if (!saveTaken(item.id)) add("later", item);
		}
	};
	addLater(1);

	const perFollow = new Map<number, number>();
	for (const { followId } of done) {
		if (followId) perFollow.set(followId, (perFollow.get(followId) ?? 0) + 1);
	}
	for (const item of fresh) {
		if (has("new") >= MAX_NEW) break;
		const count = perFollow.get(item.followId) ?? 0;
		if (count >= MAX_PER_FOLLOW) continue;
		if (keys.includes(`new:${item.id}`)) continue;
		if (add("new", item)) perFollow.set(item.followId, count + 1);
	}
	addLater(MAX_LATER);

	const old = vault?.find((id) => !saveTaken(id));
	if (old !== undefined && !has("vault")) keys.push(`vault:${old}`);
	return keys;
}
