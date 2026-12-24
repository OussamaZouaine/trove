// The service worker: it shows reminder notifications, also while no Trove tab
// is open. Sent by `src/server/reminders.server.ts`. It caches nothing.
self.addEventListener("push", (event) => {
	const data = event.data?.json() ?? {};
	event.waitUntil(
		self.registration.showNotification(data.title ?? "Trove", {
			body: data.body,
			icon: "/push-icon.png",
			tag: data.tag,
			data: { url: data.url ?? "/later" },
		}),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	event.waitUntil(self.clients.openWindow(event.notification.data.url));
});
