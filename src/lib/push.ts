// This browser's side of reminders: permission, the service worker
// (`public/sw.js`) and its push subscription. Client only.

type Device = { endpoint: string; p256dh: string; auth: string };

export function pushSupported() {
	return (
		"serviceWorker" in navigator &&
		"PushManager" in window &&
		"Notification" in window
	);
}

export async function currentSubscription() {
	const registration = await navigator.serviceWorker.getRegistration();
	return (await registration?.pushManager.getSubscription()) ?? null;
}

// Call it straight from a click: browsers only ask for permission then.
export async function enablePush(
	getKey: () => Promise<string | null>,
	save: (device: Device) => Promise<unknown>,
) {
	if (!pushSupported()) {
		throw new Error("This browser can't show notifications");
	}
	if ((await Notification.requestPermission()) !== "granted") {
		throw new Error(
			"Notifications are blocked. Allow them for this site in your browser.",
		);
	}
	const key = await getKey();
	if (!key) throw new Error("Reminders aren't set up on this server yet");
	await navigator.serviceWorker.register("/sw.js");
	const registration = await navigator.serviceWorker.ready;
	const subscription = await registration.pushManager.subscribe({
		userVisibleOnly: true,
		applicationServerKey: key,
	});
	const { endpoint, keys } = subscription.toJSON();
	await save({
		endpoint: endpoint ?? "",
		p256dh: keys?.p256dh ?? "",
		auth: keys?.auth ?? "",
	});
}

export async function disablePush(
	remove: (endpoint: string) => Promise<unknown>,
) {
	if (!pushSupported()) return;
	const subscription = await currentSubscription();
	if (!subscription) return;
	await remove(subscription.endpoint);
	await subscription.unsubscribe();
}
