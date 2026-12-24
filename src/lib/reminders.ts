// The choices in "Remind me", and which push addresses the server may call. Pure,
// so both are tested without a browser or a database.

// The push services of Chrome/Edge (Google, Windows), Firefox and Safari.
const PUSH_HOSTS = [
	"fcm.googleapis.com",
	".push.services.mozilla.com",
	".push.apple.com",
	".notify.windows.com",
];

// A subscription's address comes from the browser, so from anyone who can call
// the API, and the server POSTs to it: only the known push services pass.
export function isPushEndpoint(value: string) {
	const url = URL.parse(value);
	if (url?.protocol !== "https:" || url.port !== "") return false;
	return PUSH_HOSTS.some((host) =>
		host.startsWith(".") ? url.hostname.endsWith(host) : url.hostname === host,
	);
}

// The quick choices, in the visitor's own time zone.
export function reminderPresets(now: Date) {
	const at = (days: number, hour: number) => {
		const date = new Date(now);
		date.setDate(date.getDate() + days);
		date.setHours(hour, 0, 0, 0);
		return date;
	};
	// The coming Saturday; on a Saturday, the next one.
	const toSaturday = (6 - now.getDay() + 7) % 7 || 7;
	const presets = [
		{ label: "Tomorrow morning", at: at(1, 9) },
		{ label: "This weekend", at: at(toSaturday, 10) },
	];
	const tonight = at(0, 20);
	return tonight > now
		? [{ label: "Tonight", at: tonight }, ...presets]
		: presets;
}

export function reminderLabel(at: Date) {
	return at.toLocaleString("en-US", {
		weekday: "short",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
}
