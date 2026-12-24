// The reminders list on the Later page.
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { BookmarkRow } from "#/components/bookmark-row";
import { Button } from "#/components/ui/button";
import type { bookmarks } from "#/db/schema.server";
import { useReminder } from "#/hooks/use-reminder";
import { reminderLabel } from "#/lib/reminders";

type Bookmark = typeof bookmarks.$inferSelect;

export function ComingUp({ items }: { items: Bookmark[] }) {
	const { busy, set } = useReminder();
	// Times are written in the visitor's zone, which the server doesn't know, so
	// they appear after the first render in the browser.
	const [now, setNow] = useState<number | null>(null);
	useEffect(() => setNow(Date.now()), []);

	return (
		<section className="flex flex-col gap-3">
			<h2 className="font-display text-lg font-black">Coming up</h2>
			<ul className="card-surface divide-y overflow-hidden">
				{items.map((item) => {
					const when =
						now !== null && item.remindAt
							? `${item.remindAt.getTime() <= now ? "Due · " : ""}${reminderLabel(item.remindAt)}`
							: null;
					return (
						<li key={item.id}>
							<BookmarkRow
								bookmark={item}
								action={
									<span className="flex shrink-0 items-center gap-2">
										<span className="hidden text-xs font-semibold text-muted-foreground sm:inline">
											{when}
										</span>
										<Button
											type="button"
											variant="ghost"
											className="size-11 rounded-full p-0"
											disabled={busy}
											aria-label={`Cancel reminder for ${item.title ?? item.url}`}
											title="Cancel reminder"
											onClick={() => set(item.id, null)}
										>
											<X aria-hidden="true" />
										</Button>
									</span>
								}
							/>
							{/* A phone has no room for it beside the title. */}
							<p className="px-4 pb-3 text-xs font-semibold text-muted-foreground sm:hidden">
								{when}
							</p>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
