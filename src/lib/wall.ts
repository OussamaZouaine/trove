// Pure helpers for the home page's wall and its search-or-paste field.

const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];

// The heading a bookmark sits under. UTC on purpose: the page is server
// rendered, and local time would group differently there and in the browser
// (a hydration mismatch).
export function savedGroup(saved: Date, now: Date): string {
	const days = (now.getTime() - saved.getTime()) / 86_400_000;
	if (days < 7) return "This week";
	const months =
		(now.getUTCFullYear() - saved.getUTCFullYear()) * 12 +
		now.getUTCMonth() -
		saved.getUTCMonth();
	if (months === 0) return "Earlier this month";
	if (months === 1) return "Last month";
	const month = MONTHS[saved.getUTCMonth()];
	return months < 12 ? month : `${month} ${saved.getUTCFullYear()}`;
}

// "link" is certainly an address (don't search for it), "maybe" is a bare
// domain (search, but also offer to save), "words" is a search.
export function readAsk(text: string): "link" | "maybe" | "words" {
	const value = text.trim();
	if (/\s/.test(value)) return "words";
	if (/^(https?:\/\/|www\.)\S+\.\S+$/i.test(value)) return "link";
	if (/^[\w-]+(\.[\w-]+)*\.[a-z]{2,}\/\S*$/i.test(value)) return "link";
	if (/^[\w-]+(\.[\w-]+)*\.[a-z]{2,}$/i.test(value)) return "maybe";
	return "words";
}
