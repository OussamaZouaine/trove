import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useAction } from "#/hooks/use-action";
import { enablePush } from "#/lib/push";
import { reminderLabel } from "#/lib/reminders";
import {
	getPushKey,
	remindBookmark,
	subscribeDevice,
} from "#/server/reminders";

// Sets or cancels a bookmark's reminder. Setting one first turns notifications
// on for this browser, which asks for permission the first time.
export function useReminder() {
	const { busy, run } = useAction();
	const getKey = useServerFn(getPushKey);
	const subscribe = useServerFn(subscribeDevice);
	const remind = useServerFn(remindBookmark);

	return {
		busy,
		set: (id: number, at: Date | null) =>
			run(async () => {
				if (at) {
					await enablePush(
						() => getKey(),
						(data) => subscribe({ data }),
					);
				}
				await remind({ data: { id, at } });
				toast(at ? `Reminder set: ${reminderLabel(at)}` : "Reminder cancelled");
			}),
	};
}
