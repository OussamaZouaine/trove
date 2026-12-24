// Settings > Reminders: notifications for this browser, and a test.
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import {
	currentSubscription,
	disablePush,
	enablePush,
	pushSupported,
} from "#/lib/push";
import {
	getPushKey,
	sendTestNotification,
	subscribeDevice,
	unsubscribeDevice,
} from "#/server/reminders";

export function ReminderSettings() {
	const getKey = useServerFn(getPushKey);
	const subscribe = useServerFn(subscribeDevice);
	const unsubscribe = useServerFn(unsubscribeDevice);
	const test = useServerFn(sendTestNotification);
	const [on, setOn] = useState<boolean | null>(null);
	const [busy, setBusy] = useState(false);
	const [supported, setSupported] = useState(true);

	useEffect(() => {
		if (!pushSupported()) {
			setSupported(false);
			return;
		}
		void currentSubscription().then((found) => setOn(found !== null));
	}, []);

	async function run(work: () => Promise<unknown>) {
		setBusy(true);
		try {
			await work();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "That didn't work");
		} finally {
			setBusy(false);
		}
	}

	if (!supported) {
		return (
			<p className="text-sm text-muted-foreground">
				This browser can't show notifications. On an iPhone, add Trove to the
				home screen first and open it from there.
			</p>
		);
	}

	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm text-muted-foreground">
				Choose "Remind me" in a save's menu and this browser shows a
				notification at that time, even with Trove closed. The browser itself
				has to be running. {on ? "Notifications are on here." : ""}
			</p>
			<div className="flex flex-wrap gap-2">
				<Button
					type="button"
					variant="outline"
					className="h-11 px-5"
					disabled={busy || on === null}
					onClick={() =>
						run(async () => {
							if (on) {
								await disablePush((endpoint) =>
									unsubscribe({ data: { endpoint } }),
								);
							} else {
								await enablePush(
									() => getKey(),
									(data) => subscribe({ data }),
								);
							}
							setOn(!on);
						})
					}
				>
					{on ? "Turn off on this device" : "Turn on on this device"}
				</Button>
				{on && (
					<Button
						type="button"
						variant="secondary"
						className="h-11 px-5"
						disabled={busy}
						onClick={() =>
							run(async () => {
								await test();
								toast("Test sent");
							})
						}
					>
						Send test
					</Button>
				)}
			</div>
		</div>
	);
}
