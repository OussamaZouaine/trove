import { ExternalLink, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";

// Plays a saved YouTube video in a modal (shadcn Dialog, Radix underneath)
// instead of inside the card. `children` is whatever should open it: the card's
// thumbnail button or the list row's thumbnail.
//
// Why a dialog: the player gets a big 16:9 stage that doesn't depend on the
// card's size, the board doesn't reflow when a video starts, and Escape or a
// click outside closes it.
//
// It also keeps the "facade" idea this app relies on: Radix only mounts the
// dialog's content while it is OPEN, so no YouTube player (scripts, network,
// memory) exists until you click, and closing unmounts the iframe, which
// stops the video. Many videos on one board stay cheap, which is the whole
// point of an app that exists to stop tabs from eating RAM.
export function VideoDialog({
	embedUrl,
	url,
	title,
	channel,
	children,
}: {
	embedUrl: string;
	// The original watch URL, for the "Open on YouTube" link.
	url: string;
	title: string;
	// For YouTube bookmarks the description column holds the channel name.
	channel?: string | null;
	children: ReactNode;
}) {
	return (
		<Dialog>
			<DialogTrigger asChild>{children}</DialogTrigger>
			{/* Our own header replaces the default close button, which would sit on
			    top of the video. `p-0 gap-0` lets the player touch the edges. */}
			<DialogContent
				showCloseButton={false}
				className="gap-0 overflow-hidden p-0 sm:max-w-4xl"
			>
				<div className="flex items-center gap-3 border-b p-4">
					<div className="flex min-w-0 grow flex-col">
						<DialogTitle className="line-clamp-1 text-base font-semibold tracking-tight">
							{title}
						</DialogTitle>
						{/* Radix expects a description for screen readers; the channel name
						    is the most useful one, with a fallback. */}
						<DialogDescription className="line-clamp-1 text-xs">
							{channel ? `${channel} · YouTube video` : "YouTube video"}
						</DialogDescription>
					</div>
					<Button
						asChild
						variant="ghost"
						size="icon-sm"
						title="Open on YouTube"
					>
						<a
							href={url}
							target="_blank"
							rel="noopener noreferrer"
							aria-label="Open on YouTube"
						>
							<ExternalLink aria-hidden="true" />
						</a>
					</Button>
					<DialogClose asChild>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label="Close"
						>
							<X aria-hidden="true" />
						</Button>
					</DialogClose>
				</div>
				<iframe
					// `autoplay=1`: opening the dialog was a click, which counts as the
					// user gesture browsers require for autoplay.
					src={`${embedUrl}?autoplay=1`}
					title={title}
					className="aspect-video w-full bg-black"
					allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
					allowFullScreen
				/>
			</DialogContent>
		</Dialog>
	);
}
