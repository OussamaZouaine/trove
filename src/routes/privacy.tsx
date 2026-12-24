// The public privacy page, linked from Google's sign-in setup. It states what
// the code does: update it when what is stored or sent elsewhere changes.
import { createFileRoute, Link } from "@tanstack/react-router";
import { Wordmark } from "#/components/trove-logo";

// CONCEPT: a route outside `_app` has no login guard, so anyone can read it.
export const Route = createFileRoute("/privacy")({
	head: () => ({ meta: [{ title: "Privacy - Trove" }] }),
	component: PrivacyPage,
});

const SECTIONS: { title: string; points: string[] }[] = [
	{
		title: "What Trove is",
		points: [
			"A small, private app for saving links and videos. It is not open to the public: you can only join if the person running it invited you.",
		],
	},
	{
		title: "What is stored",
		points: [
			"Your name, email address and profile picture, from Google when you sign in with it, along with the sign-in tokens Google returns. Trove never sees your Google password and cannot read your email, files or contacts.",
			"What you save: links, their titles, descriptions and preview pictures, your collections, summaries and tags, what you chose in Daily dig, what you marked to watch or read later, and where you left a video.",
			"The channels and blogs you follow, what they recently published, and what you ticked off in each day's edition.",
			"For each signed-in browser: its IP address and browser name, to keep you signed in. Trove also notes when you last used it.",
			"If you use the browser extension: the name you give each access token and when it was last used.",
			"If you use reminders: the time you chose, and for each browser with notifications on, the address and keys its push service gave it.",
		],
	},
	{
		title: "Who can see it",
		points: [
			"Other people using Trove cannot see what you save.",
			"The person running Trove sees your name, email, when you joined and were last active, and counts of saves and summaries (also per day, and split into videos and links or what was kept, queued or let go across everyone), not the saves themselves. They do run the database, so they have technical access to what is in it.",
			"Nothing is sold, and there are no ads or analytics trackers.",
		],
	},
	{
		title: "Services involved",
		points: [
			"Trove is hosted on Railway, which also holds the database.",
			"Reminders are delivered through your browser maker's push service (Google, Mozilla, Apple or Microsoft). The message is encrypted, so the service sees when it was sent, not what it says.",
			"Trove's server reads the channels and blogs you follow. If it has a YouTube API key, it asks Google for the channel and the length of its videos.",
			"To draw a preview, Trove's server opens the page you save. Your browser loads preview pictures and site icons straight from the sites that host them, including Google's icon service.",
			"If smart summaries are switched on for you and you ask for one, the link and its text are sent to Google's Gemini API. It is used on the free tier, where Google may use what is sent to improve its products, so don't summarize anything private.",
			"If smart summaries are switched on for you and you use the extension's Stash tabs, the titles and addresses of the new tabs (without anything after a question mark) your collection names and the titles of a few links in each collection are sent to the same service to suggest where each one goes.",
			"Trove's pages load their fonts from Google Fonts, and playing a video loads YouTube's player. Both see your IP address, and YouTube may set its own cookies.",
			"Trove's own cookies and browser storage are used only to keep you signed in and remember your layout and theme.",
		],
	},
	{
		title: "Leaving",
		points: [
			"You can export your links and delete your account in Settings, under Your data. Deleting removes your account and everything you saved. Copies in database backups may remain for a while.",
			"For any question or request, ask the person who invited you.",
		],
	},
];

function PrivacyPage() {
	return (
		<main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-8 p-6 sm:py-12">
			<Link to="/" className="-ml-2 w-fit">
				<Wordmark />
			</Link>
			<h1 className="font-display text-3xl font-black tracking-tight">
				Privacy
			</h1>
			{SECTIONS.map((section) => (
				<section key={section.title} className="flex flex-col gap-2">
					<h2 className="font-display text-xl font-black">{section.title}</h2>
					<ul className="flex flex-col gap-2 text-muted-foreground">
						{section.points.map((point) => (
							<li key={point}>{point}</li>
						))}
					</ul>
				</section>
			))}
		</main>
	);
}
