// The follows behind the Daily Edition, in a side sheet so the page itself stays
// about today.
import { useServerFn } from "@tanstack/react-start";
import { Rss, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetTitle,
	SheetTrigger,
} from "#/components/ui/sheet";
import { useAction } from "#/hooks/use-action";
import { followSite, openEdition, unfollowSite } from "#/server/edition";

export function Following({
	follows,
	day,
}: {
	follows: Awaited<ReturnType<typeof openEdition>>["follows"];
	day: string;
}) {
	const { busy, run } = useAction();
	const follow = useServerFn(followSite);
	const unfollow = useServerFn(unfollowSite);
	const open = useServerFn(openEdition);
	const [address, setAddress] = useState("");

	async function submit(event: FormEvent) {
		event.preventDefault();
		const ok = await run(async () => {
			const added = await follow({ data: { address } });
			// Picks again, so what it published shows up today.
			await open({ data: { day, redo: true } });
			toast(`Following ${added.title}`);
		});
		if (ok) setAddress("");
	}

	return (
		<Sheet>
			<SheetTrigger
				render={
					<Button type="button" variant="secondary" className="h-11 px-4" />
				}
			>
				<Rss aria-hidden="true" />
				{follows.length ? `Following ${follows.length}` : "Follow someone"}
			</SheetTrigger>
			<SheetContent className="gap-4 overflow-y-auto p-5 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
				<SheetTitle className="font-display text-2xl font-black">
					Following
				</SheetTitle>
				<SheetDescription>
					Paste a YouTube channel, a Substack or a blog. Their new posts show up
					in your edition.
				</SheetDescription>
				<form onSubmit={submit} className="flex flex-col gap-2">
					<Input
						aria-label="Address to follow"
						placeholder="youtube.com/@name or name.substack.com"
						value={address}
						onChange={(event) => setAddress(event.target.value)}
						required
						maxLength={2000}
						className="h-11 rounded-full px-4"
					/>
					<Button type="submit" className="h-11 font-bold" disabled={busy}>
						{busy ? "Looking…" : "Follow"}
					</Button>
				</form>
				<ul className="flex flex-col gap-1">
					{follows.map((item) => (
						<li
							key={item.id}
							className="flex items-center gap-2 rounded-full bg-muted pl-4 font-semibold"
						>
							<a
								href={item.siteUrl ?? undefined}
								target="_blank"
								rel="noopener noreferrer"
								className="min-w-0 flex-1 truncate hover:text-brand"
							>
								{item.title}
							</a>
							{item.failed && (
								<span className="text-xs text-muted-foreground">
									(couldn't load)
								</span>
							)}
							<Button
								type="button"
								variant="ghost"
								className="size-11 rounded-full p-0"
								disabled={busy}
								aria-label={`Unfollow ${item.title}`}
								onClick={() => run(() => unfollow({ data: { id: item.id } }))}
							>
								<X aria-hidden="true" />
							</Button>
						</li>
					))}
				</ul>
			</SheetContent>
		</Sheet>
	);
}
