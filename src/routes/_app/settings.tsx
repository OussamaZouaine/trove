import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { cn } from "cn";
import {
	Copy,
	Download,
	KeyRound,
	LogOut,
	Puzzle,
	Trash2,
	X,
} from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { ReminderSettings } from "#/components/reminder-settings";
import { StickerAlertContent } from "#/components/sticker-alert";
import {
	BellSticker,
	BoxSticker,
	DoorSticker,
	FaceSticker,
	KeySticker,
	PaletteSticker,
	PuzzleSticker,
	SparkSticker,
	TrashSticker,
} from "#/components/stickers";
import { AlertDialog, AlertDialogTrigger } from "#/components/ui/alert-dialog";
import { Button, buttonVariants } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { authClient } from "#/lib/auth-client";
import { CONFIRM_WORD } from "#/lib/confirm-delete";
import { EXTENSION_FILES } from "#/lib/extension";
import { disablePush } from "#/lib/push";
import { getStoredTheme, saveTheme, type Theme } from "#/lib/theme";
import { deleteMyAccount } from "#/server/access";
import {
	createApiToken,
	deleteApiToken,
	listApiTokens,
} from "#/server/api-tokens";
import { deleteAllBookmarks } from "#/server/bookmarks";
import { getEnrichStats } from "#/server/enrich";
import { exportBookmarks } from "#/server/export";
import { getExtensionVersion } from "#/server/extension";
import { unsubscribeDevice } from "#/server/reminders";

export const Route = createFileRoute("/_app/settings")({
	// These are independent, so load them together (and
	// reload after `router.invalidate()`, like every other loader in the app).
	loader: async () => {
		const [tokens, enrich, extensionVersion] = await Promise.all([
			listApiTokens(),
			getEnrichStats(),
			getExtensionVersion(),
		]);
		return { tokens, enrich, extensionVersion };
	},
	component: SettingsPage,
});

type SettingsSectionId =
	| "account"
	| "appearance"
	| "reminders"
	| "password"
	| "extension"
	| "enrich"
	| "data"
	| "sign-out";

// Sidebar entries in the Settings dialog, one per group. The sticker shows in
// the nav and again, large, on the group's tinted header.
const SECTIONS: {
	id: SettingsSectionId;
	label: string;
	Art: (props: { className?: string }) => ReactNode;
	tint: string;
}[] = [
	{ id: "account", label: "Account", Art: FaceSticker, tint: "bg-butter-soft" },
	{
		id: "appearance",
		label: "Appearance",
		Art: PaletteSticker,
		tint: "bg-brand-soft",
	},
	{
		id: "reminders",
		label: "Reminders",
		Art: BellSticker,
		tint: "bg-mint-soft",
	},
	{
		id: "password",
		label: "Password",
		Art: KeySticker,
		tint: "bg-butter-soft",
	},
	{
		id: "extension",
		label: "Browser extension",
		Art: PuzzleSticker,
		tint: "bg-mint-soft",
	},
	{
		id: "enrich",
		label: "Smart summaries",
		Art: SparkSticker,
		tint: "bg-brand-soft",
	},
	{ id: "data", label: "Your data", Art: BoxSticker, tint: "bg-mint-soft" },
	{
		id: "sign-out",
		label: "Sign out",
		Art: DoorSticker,
		tint: "bg-danger-soft",
	},
];

// The /settings page is a dialog over the app shell.
//
// CONCEPT: a dialog-backed route. It keeps its own URL and loader (so it can
// be linked, reloaded, and is covered by `_app`'s login guard), but instead of
// rendering a page it opens a modal Dialog. Closing goes back in history to
// the page the dialog was opened from; a direct visit has no in-app history
// and falls back to the board. Next.js equivalent: parallel routes rendering
// a modal alongside the page, or a dialog driven by a query param.
function SettingsPage() {
	const { user } = Route.useRouteContext();
	const router = useRouter();
	const [active, setActive] = useState<SettingsSectionId>("account");
	// Google accounts have no password here, and the owner can't delete theirs.
	const sections = SECTIONS.filter(
		(section) => section.id !== "password" || user.hasPassword,
	);

	function closeSettings() {
		if (router.history.canGoBack()) {
			router.history.back();
			return;
		}
		router.navigate({ to: "/" });
	}

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) closeSettings();
			}}
		>
			<DialogContent
				showCloseButton={false}
				className="flex h-[calc(100dvh-2rem)] max-h-[720px] w-[calc(100vw-2rem)] max-w-[1040px] flex-col gap-0 overflow-hidden rounded-[26px] bg-background p-0 sm:max-w-[1040px]"
			>
				<DialogDescription className="sr-only">
					Manage your account, appearance, browser extension, smart summaries,
					and data.
				</DialogDescription>

				<header className="flex shrink-0 items-center justify-between gap-3 px-5 pt-4 pb-2 sm:px-6">
					<DialogTitle className="font-display text-2xl font-black tracking-tight">
						Settings
					</DialogTitle>
					<DialogClose
						render={
							<Button
								type="button"
								variant="ghost"
								size="icon-lg"
								className="-mr-2 size-11 text-muted-foreground hover:text-foreground"
							/>
						}
					>
						<X aria-hidden="true" />
						<span className="sr-only">Close settings</span>
					</DialogClose>
				</header>

				<div className="flex min-h-0 flex-1 flex-col md:flex-row">
					{/* A column on desktop, a scrolling row on phones. */}
					<nav
						aria-label="Settings sections"
						className="flex shrink-0 gap-1 overflow-x-auto px-3 py-2 [scrollbar-width:none] md:w-56 md:flex-col md:overflow-y-auto md:px-4 [&::-webkit-scrollbar]:hidden"
					>
						{sections.map((section) => {
							const { Art } = section;
							const selected = section.id === active;
							return (
								<button
									key={section.id}
									type="button"
									aria-current={selected ? "page" : undefined}
									onClick={() => setActive(section.id)}
									className={cn(
										"group flex h-11 shrink-0 items-center gap-2.5 rounded-full px-3.5 text-left text-sm font-semibold whitespace-nowrap transition-[color,background-color,scale] duration-210 ease-release outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.96]",
										selected
											? "bg-foreground text-background"
											: "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
									)}
								>
									<Art className="size-6 shrink-0 motion-safe:transition-transform motion-safe:group-hover:-rotate-8 group-aria-[current=page]:-rotate-8" />
									{section.label}
								</button>
							);
						})}
					</nav>

					{/* Keyed by section so switching starts the new section at the
					    top of its own scroll area. */}
					<div
						key={active}
						className="min-h-0 min-w-0 flex-1 overflow-y-auto px-5 pt-3 pb-6 sm:px-6"
					>
						<div className="flex w-full max-w-2xl flex-col gap-6">
							<SettingsSection
								id={active}
								name={user.name}
								email={user.email}
								owner={user.role === "owner"}
							/>
						</div>
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}

function SettingsSection({
	id,
	name,
	email,
	owner,
}: {
	id: SettingsSectionId;
	name: string;
	email: string;
	owner: boolean;
}) {
	switch (id) {
		case "account":
			return (
				<SettingsGroup
					id="account"
					description="How you sign in and what we call you."
				>
					{/* `key` remounts the form when the saved name changes, so its
					    field starts from the new value without an effect to sync it. */}
					<AccountForm key={name} name={name} email={email} />
				</SettingsGroup>
			);
		case "appearance":
			return (
				<SettingsGroup
					id="appearance"
					description="Pick a theme for this device."
				>
					<ThemePicker />
				</SettingsGroup>
			);
		case "reminders":
			return (
				<SettingsGroup
					id="reminders"
					description="Notifications for the saves you want to come back to."
				>
					<ReminderSettings />
				</SettingsGroup>
			);
		case "password":
			return (
				<SettingsGroup id="password" description="Change it whenever you like.">
					<ChangePassword />
				</SettingsGroup>
			);
		case "extension":
			return (
				<SettingsGroup
					id="extension"
					description="Save the page you are on without opening Trove."
				>
					<GetExtension />
					<ApiTokens />
				</SettingsGroup>
			);
		case "enrich":
			return (
				<SettingsGroup
					id="enrich"
					description="Summarize saved links and videos, and tag them automatically."
				>
					<EnrichPanel />
				</SettingsGroup>
			);
		case "data":
			return (
				<SettingsGroup id="data" description="It is yours. Take it with you.">
					<ExportData />
					<DeleteAllData />
					{!owner && <DeleteAccount email={email} />}
				</SettingsGroup>
			);
		case "sign-out":
			return (
				<SettingsGroup
					id="sign-out"
					description="End this session on this device."
				>
					<SignOut />
				</SettingsGroup>
			);
	}
}

// One category's panel in the right column: label and description, then a
// rounded card holding its controls (the dialog's version of the old page
// sections with hairline dividers).
function SettingsGroup({
	id,
	description,
	children,
}: {
	id: SettingsSectionId;
	description: string;
	children: ReactNode;
}) {
	const section = SECTIONS.find((s) => s.id === id) ?? SECTIONS[0];
	const { Art } = section;
	return (
		<section className="flex flex-col gap-4">
			<div
				className={cn(
					"flex items-center gap-4 rounded-[26px] px-5 py-4",
					section.tint,
				)}
			>
				<Art className="size-16 shrink-0 -rotate-8 motion-safe:animate-in motion-safe:zoom-in-50" />
				<div className="flex flex-col gap-0.5">
					<h3 className="font-display text-xl font-black tracking-tight">
						{section.label}
					</h3>
					<p className="text-sm text-muted-foreground">{description}</p>
				</div>
			</div>
			<div className="card-surface">
				{/* 26px card minus 7px padding leaves 19px for anything inside. */}
				<div className="flex flex-col gap-6 p-3 sm:p-4">{children}</div>
			</div>
		</section>
	);
}

// Name is editable; the email is the sign-in identity and is shown read-only
// (greyed), because changing it would need email verification, which Trove
// does not have.
function AccountForm({ name, email }: { name: string; email: string }) {
	const router = useRouter();
	const [value, setValue] = useState(name);
	const [error, setError] = useState("");
	const [saved, setSaved] = useState(false);
	const [busy, setBusy] = useState(false);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError("");
		setSaved(false);
		const trimmed = value.trim();
		if (!trimmed) return setError("Give yourself a name.");

		setBusy(true);
		const { error: failure } = await authClient.updateUser({ name: trimmed });
		setBusy(false);
		if (failure) return setError("Could not save. Try again.");
		// Re-run `beforeLoad` so the layout's `user` (and this form) get the new name.
		await router.invalidate();
		setSaved(true);
	}

	return (
		<form onSubmit={handleSubmit} className="flex flex-col gap-5">
			<div className="flex flex-col gap-2">
				<Label htmlFor="name">Name</Label>
				<Input
					id="name"
					autoComplete="name"
					required
					maxLength={60}
					value={value}
					onChange={(e) => setValue(e.target.value)}
					className="h-11"
				/>
			</div>
			<div className="flex flex-col gap-2">
				<Label htmlFor="email">Email</Label>
				<Input
					id="email"
					type="email"
					value={email}
					readOnly
					disabled
					className="h-11 bg-muted"
				/>
			</div>
			{error && (
				<p role="alert" className="text-sm font-medium text-destructive">
					{error}
				</p>
			)}
			{/* <output> has an implicit "status" role: announced politely. */}
			{saved && (
				<output className="text-sm font-medium text-mint">Saved.</output>
			)}
			<Button
				type="submit"
				disabled={busy || value.trim() === name}
				className="h-11 w-fit px-5"
			>
				{busy ? "Saving..." : "Save changes"}
			</Button>
		</form>
	);
}

// Change the password. Better Auth checks the current one on the server, so a
// stolen, still-open browser tab can't change it without knowing it.
function ChangePassword() {
	const [current, setCurrent] = useState("");
	const [next, setNext] = useState("");
	const [repeat, setRepeat] = useState("");
	const [error, setError] = useState("");
	const [done, setDone] = useState(false);
	const [busy, setBusy] = useState(false);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError("");
		setDone(false);
		// Cheap checks first, so a typo doesn't cost a round trip.
		if (next.length < 8) return setError("Use at least 8 characters.");
		if (next !== repeat) return setError("The new passwords do not match.");

		setBusy(true);
		const { error: failure } = await authClient.changePassword({
			currentPassword: current,
			newPassword: next,
			// Also signs out every other browser that was signed in.
			revokeOtherSessions: true,
		});
		setBusy(false);
		if (failure) {
			setError(
				failure.status === 429
					? "Too many attempts. Wait a moment and try again."
					: "The current password is wrong.",
			);
			return;
		}
		setCurrent("");
		setNext("");
		setRepeat("");
		setDone(true);
	}

	return (
		<form onSubmit={handleSubmit} className="flex flex-col gap-5">
			<div className="flex flex-col gap-2">
				<Label htmlFor="current-password">Current password</Label>
				<Input
					id="current-password"
					type="password"
					autoComplete="current-password"
					required
					value={current}
					onChange={(e) => setCurrent(e.target.value)}
					className="h-11"
				/>
			</div>
			<div className="flex flex-col gap-2">
				<Label htmlFor="new-password">New password</Label>
				<Input
					id="new-password"
					type="password"
					autoComplete="new-password"
					required
					minLength={8}
					value={next}
					onChange={(e) => setNext(e.target.value)}
					className="h-11"
				/>
			</div>
			<div className="flex flex-col gap-2">
				<Label htmlFor="repeat-password">Repeat new password</Label>
				<Input
					id="repeat-password"
					type="password"
					autoComplete="new-password"
					required
					value={repeat}
					onChange={(e) => setRepeat(e.target.value)}
					className="h-11"
				/>
			</div>
			{error && (
				<p role="alert" className="text-sm font-medium text-destructive">
					{error}
				</p>
			)}
			{done && (
				<output className="text-sm font-medium text-mint">
					Password changed. Other devices were signed out.
				</output>
			)}
			<Button type="submit" disabled={busy} className="h-11 w-fit px-5">
				{busy ? "Saving..." : "Change password"}
			</Button>
		</form>
	);
}

// Three cards (Light, Dark, System). They are real radio inputs, hidden but
// focusable, wrapped in labels: the browser gives arrow-key navigation and
// screen-reader support for free, and `has-checked` styles the card whose radio
// is selected. The previews use fixed colors on purpose: each one shows what
// that theme looks like, whichever theme is active now.
const THEMES: { value: Theme; label: string; preview: string }[] = [
	{ value: "light", label: "Light", preview: "bg-white" },
	{ value: "dark", label: "Dark", preview: "bg-[#222429]" },
	{
		value: "system",
		label: "System",
		preview: "bg-linear-to-r from-white from-50% to-[#222429] to-50%",
	},
];

function ThemePicker() {
	// Start with the default, then read the real choice after mounting: the
	// server cannot know this device's localStorage, so reading it during the
	// first render would make server and browser HTML disagree.
	const [theme, setTheme] = useState<Theme>("light");
	useEffect(() => setTheme(getStoredTheme()), []);

	function choose(next: Theme) {
		setTheme(next);
		saveTheme(next);
	}

	return (
		<fieldset className="flex flex-wrap gap-3">
			<legend className="sr-only">Theme</legend>
			{THEMES.map((t) => (
				<label
					key={t.value}
					className="group flex w-28 cursor-pointer flex-col gap-2 rounded-[19px] border-2 p-3 transition-colors has-checked:border-brand has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
				>
					<input
						type="radio"
						name="theme"
						value={t.value}
						checked={theme === t.value}
						onChange={() => choose(t.value)}
						className="sr-only"
					/>
					<span className={`h-12 rounded-xl border ${t.preview}`} />
					<span className="text-sm font-medium group-has-checked:text-brand">
						{t.label}
					</span>
				</label>
			))}
		</fieldset>
	);
}

// Download links for the extension. Firefox installs its signed file straight
// from the link (no `download` attribute, or it would only save it); Chrome and
// Edge refuse installs from a website, so they get a zip to load by hand.
function GetExtension() {
	const { extensionVersion } = Route.useLoaderData();
	// Read after mounting: the server's HTML can't know the browser.
	const [firefox, setFirefox] = useState(false);
	useEffect(() => setFirefox(navigator.userAgent.includes("Firefox")), []);

	const firefoxLink = (
		<a
			key="firefox"
			href={EXTENSION_FILES.firefox}
			className={buttonVariants({
				variant: firefox ? "default" : "outline",
				className: "h-11 w-fit px-5",
			})}
		>
			<Puzzle aria-hidden="true" />
			Install for Firefox
		</a>
	);
	const chromeLink = (
		<a
			key="chrome"
			href={EXTENSION_FILES.chrome}
			download
			className={buttonVariants({
				variant: firefox ? "outline" : "default",
				className: "h-11 w-fit px-5",
			})}
		>
			<Download aria-hidden="true" />
			Download for Chrome or Edge
		</a>
	);

	return (
		<div className="flex flex-col gap-3">
			<p className="text-sm font-semibold">
				Get the extension{" "}
				<span className="font-normal text-muted-foreground">
					v{extensionVersion}
				</span>
			</p>
			<div className="flex flex-wrap gap-2">
				{firefox ? [firefoxLink, chromeLink] : [chromeLink, firefoxLink]}
			</div>
			<div className="text-xs text-muted-foreground">
				<p>In Chrome or Edge, after downloading:</p>
				<ol className="list-decimal pl-4">
					<li>Unzip the file into a folder you will keep.</li>
					<li>Open chrome://extensions (or edge://extensions).</li>
					<li>Turn on Developer mode.</li>
					<li>Choose Load unpacked and pick that folder.</li>
				</ol>
			</div>
			<p className="text-xs text-muted-foreground">
				Then create a token below and paste it into the extension's options.
			</p>
		</div>
	);
}

// Tokens for the browser extension. A token is shown once, at creation; after
// that only its prefix is listed, because the server keeps just a hash. Revoking
// one cuts off any extension using it immediately.
function ApiTokens() {
	const router = useRouter();
	const { tokens } = Route.useLoaderData();
	const createFn = useServerFn(createApiToken);
	const [name, setName] = useState("");
	const [created, setCreated] = useState("");
	const [copied, setCopied] = useState(false);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);

	async function handleCreate(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError("");
		setCopied(false);
		setCreated("");
		setBusy(true);
		try {
			const result = await createFn({
				data: { name: name.trim() || "Browser extension" },
			});
			setCreated(result.token);
			setName("");
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not create a token.");
		} finally {
			setBusy(false);
		}
	}

	async function copyToken() {
		if (!created) return;
		try {
			await navigator.clipboard.writeText(created);
			setCopied(true);
		} catch {
			// Clipboard access can be refused; the input is selectable either way.
			setError("Could not copy. Select the token and copy it manually.");
		}
	}

	return (
		<div className="flex flex-col gap-6">
			<form onSubmit={handleCreate} className="flex flex-col gap-3">
				<div className="flex flex-col gap-2">
					<Label htmlFor="token-name">Token name</Label>
					<Input
						id="token-name"
						placeholder="Chrome on my laptop"
						maxLength={60}
						value={name}
						onChange={(e) => setName(e.target.value)}
						className="h-11"
					/>
				</div>
				<Button type="submit" disabled={busy} className="h-11 w-fit px-5">
					<KeyRound aria-hidden="true" />
					{busy ? "Creating..." : "Create token"}
				</Button>
			</form>

			{error && (
				<p role="alert" className="text-sm font-medium text-destructive">
					{error}
				</p>
			)}

			{created && (
				<div className="flex flex-col gap-2 rounded-[19px] bg-brand-soft p-4">
					<p className="text-sm font-semibold">Your new token</p>
					<div className="flex flex-wrap items-center gap-2">
						<Input
							readOnly
							value={created}
							onFocus={(e) => e.currentTarget.select()}
							className="h-11 min-w-0 flex-1 font-mono text-xs"
							aria-label="New token"
						/>
						<Button
							type="button"
							variant="outline"
							onClick={copyToken}
							className="h-11 px-4"
						>
							<Copy aria-hidden="true" />
							{copied ? "Copied" : "Copy"}
						</Button>
					</div>
					<p className="text-xs text-muted-foreground">
						Copy it now: it will not be shown again. Paste it into the
						extension's options page.
					</p>
				</div>
			)}

			<div className="flex flex-col gap-2">
				<p className="text-sm font-semibold">Active tokens</p>
				{tokens.length === 0 ? (
					<p className="text-sm text-muted-foreground">
						No tokens yet. Create one when you install the extension.
					</p>
				) : (
					<ul className="flex flex-col gap-1.5">
						{tokens.map((token) => (
							<li
								key={token.id}
								className="flex flex-wrap items-center justify-between gap-3 rounded-[19px] bg-muted px-4 py-3"
							>
								<div className="flex flex-col gap-0.5">
									<p className="text-sm font-medium">{token.name}</p>
									<p className="font-mono text-xs text-muted-foreground">
										{token.tokenPrefix}... · created{" "}
										{formatDay(token.createdAt)} ·{" "}
										{token.lastUsedAt
											? `last used ${formatDay(token.lastUsedAt)}`
											: "never used"}
									</p>
								</div>
								<RevokeToken id={token.id} name={token.name} />
							</li>
						))}
					</ul>
				)}
				<p className="text-xs text-muted-foreground">
					A token can save links and manage collections, nothing else. Treat it
					like a password.
				</p>
			</div>
		</div>
	);
}

// Status card for the Gemini enrichment. Summarizing happens per bookmark
// (Summarize in a bookmark's menu) or in bulk from the terminal
// (`pnpm enrich`), so Settings only reports counts and whether the key is set.
function EnrichPanel() {
	const { enrich } = Route.useLoaderData();
	const { pending, done, failed, configured, enabled, limit } = enrich;
	const owner = Route.useRouteContext().user.role === "owner";

	if (!enabled) {
		return (
			<p className="text-sm text-muted-foreground">
				Smart summaries aren't switched on for your account.
			</p>
		);
	}

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-col gap-1">
				<p className="text-sm font-semibold">Summary and tags</p>
				<p className="text-xs text-muted-foreground">
					{pending.toLocaleString("en-US")} pending ·{" "}
					{done.toLocaleString("en-US")} done
					{failed > 0 ? ` · ${failed.toLocaleString("en-US")} failed` : ""}
				</p>
			</div>
			{!configured && (
				<p className="text-sm text-muted-foreground">
					{owner ? (
						<>
							Add{" "}
							<code className="rounded bg-muted px-1 py-0.5 text-xs">
								GEMINI_API_KEY
							</code>{" "}
							to the server's environment to turn this on.
						</>
					) : (
						"Smart summaries are switched off on this server."
					)}
				</p>
			)}
			<p className="text-xs text-muted-foreground">
				Choose Summarize in a bookmark's ⋯ menu to summarize and tag it.
				{owner ? (
					<>
						{" "}
						For large batches or failed rows run <code>pnpm enrich</code> in a
						terminal (add <code>--all</code> to keep going, or{" "}
						<code>--retry-failed</code> for failures).
					</>
				) : (
					` You have ${limit} summaries a day.`
				)}
			</p>
		</div>
	);
}

// `Intl` with a fixed locale gives the same string on the server and in the
// browser, so the list does not change when the page hydrates.
function formatDay(value: Date | string): string {
	return new Intl.DateTimeFormat("en-US", {
		year: "numeric",
		month: "short",
		day: "numeric",
	}).format(new Date(value));
}

function RevokeToken({ id, name }: { id: number; name: string }) {
	const router = useRouter();
	const deleteFn = useServerFn(deleteApiToken);
	const [open, setOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");

	async function handleDelete() {
		setBusy(true);
		setError("");
		try {
			await deleteFn({ data: { id } });
			setOpen(false);
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not revoke the token.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<AlertDialog
			open={open}
			onOpenChange={(next) => {
				if (busy) return;
				setOpen(next);
				setError("");
			}}
		>
			<AlertDialogTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						size="icon"
						aria-label={`Revoke ${name}`}
					/>
				}
			>
				<Trash2 aria-hidden="true" />
			</AlertDialogTrigger>
			<StickerAlertContent
				art={<KeySticker className="size-24 -rotate-6" />}
				title="Revoke this token?"
				description={`"${name}" stops working immediately. Any extension using it will need a new token.`}
				error={error}
				busy={busy}
				confirmLabel={busy ? "Revoking..." : "Revoke"}
				onConfirm={handleDelete}
			/>
		</AlertDialog>
	);
}

// Export: asks the server for the file's text, then makes the browser download
// it. A download from JavaScript works by wrapping the text in a Blob (an
// in-memory file), pointing a temporary <a download> at it and clicking it.
function ExportData() {
	const exportFn = useServerFn(exportBookmarks);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [count, setCount] = useState<number | null>(null);

	async function handleExport() {
		setBusy(true);
		setError("");
		setCount(null);
		try {
			const { html, count } = await exportFn();
			const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
			const link = document.createElement("a");
			link.href = url;
			link.download = `trove-bookmarks-${new Date().toISOString().slice(0, 10)}.html`;
			link.click();
			// Free the in-memory file once the browser has started the download.
			URL.revokeObjectURL(url);
			setCount(count);
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not export.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div className="flex flex-col gap-0.5">
					<p className="text-sm font-semibold">Export bookmarks</p>
					<p className="text-sm text-muted-foreground">
						Download everything as a standard HTML file.
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					onClick={handleExport}
					disabled={busy}
					className="h-11 px-5"
				>
					<Download aria-hidden="true" />
					{busy ? "Preparing..." : "Export"}
				</Button>
			</div>
			{error && (
				<p role="alert" className="text-sm font-medium text-destructive">
					{error}
				</p>
			)}
			{count !== null && (
				<output className="text-sm font-medium text-mint">
					Exported {count.toLocaleString("en-US")} bookmarks.
				</output>
			)}
		</div>
	);
}

// The red "danger zone" row plus its confirmation dialog.
//
// CONCEPT: shadcn's AlertDialog (UI SDK underneath). Unlike a normal dialog it
// cannot be dismissed by clicking outside, it traps keyboard focus, and it
// announces itself to screen readers as an alert: right for a question that
// must be answered. Making the user TYPE a word adds friction on purpose, so a
// reflex click can't wipe the board. The server demands the same word again.
function DeleteAllData() {
	const router = useRouter();
	const deleteAll = useServerFn(deleteAllBookmarks);
	const [open, setOpen] = useState(false);
	const [typed, setTyped] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [deleted, setDeleted] = useState<number | null>(null);

	// Exact match, case-sensitive, no trimming: closest to "I meant to do this".
	const confirmed = typed === CONFIRM_WORD;

	async function handleDelete() {
		setBusy(true);
		setError("");
		try {
			const result = await deleteAll({ data: { confirm: typed } });
			setDeleted(result.deleted);
			setOpen(false);
			// The board's data is now stale (and empty); reload it.
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not delete.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-4 rounded-[19px] bg-danger-soft p-4">
				<div className="flex flex-col gap-0.5">
					<p className="text-sm font-semibold text-destructive">
						Delete all bookmarks
					</p>
					<p className="text-sm text-muted-foreground">
						This cannot be undone.
					</p>
				</div>
				<AlertDialog
					open={open}
					onOpenChange={(next) => {
						// Don't let Escape or Cancel interrupt a delete in progress.
						if (busy) return;
						setOpen(next);
						// Start from an empty box every time the dialog opens.
						setTyped("");
						setError("");
					}}
				>
					<AlertDialogTrigger
						render={
							<Button
								type="button"
								variant="destructive"
								className="h-11 px-5"
							/>
						}
					>
						Delete everything
					</AlertDialogTrigger>
					<StickerAlertContent
						art={<TrashSticker className="size-24 -rotate-6" />}
						title="Delete all bookmarks?"
						description="Every saved bookmark will be permanently deleted. Your collections stay, but they will be empty. There is no undo, so export first if you might want them back."
						error={error}
						busy={busy}
						confirmLabel={busy ? "Deleting..." : "Delete everything"}
						confirmDisabled={!confirmed}
						onConfirm={handleDelete}
					>
						<div className="flex flex-col gap-2">
							<Label htmlFor="confirm-delete" className="justify-center">
								Type {CONFIRM_WORD} to confirm
							</Label>
							<Input
								id="confirm-delete"
								value={typed}
								onChange={(e) => setTyped(e.target.value)}
								autoComplete="off"
								autoCapitalize="off"
								spellCheck={false}
								className="h-12 rounded-full text-center text-base font-semibold"
							/>
						</div>
					</StickerAlertContent>
				</AlertDialog>
			</div>
			{deleted !== null && (
				<output className="text-sm font-medium text-mint">
					Deleted {deleted.toLocaleString("en-US")} bookmarks.
				</output>
			)}
		</div>
	);
}

// Friends can leave on their own. Typing the email is the confirmation, and the
// server checks it again.
function DeleteAccount({ email }: { email: string }) {
	const remove = useServerFn(deleteMyAccount);
	const [open, setOpen] = useState(false);
	const [typed, setTyped] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");

	async function handleDelete() {
		setBusy(true);
		setError("");
		try {
			await remove({ data: { email: typed } });
			window.location.assign("/sign-in");
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not delete.");
			setBusy(false);
		}
	}

	return (
		<div className="flex flex-wrap items-center justify-between gap-4 rounded-[19px] bg-danger-soft p-4">
			<div className="flex flex-col gap-0.5">
				<p className="text-sm font-semibold text-destructive">
					Delete my account
				</p>
				<p className="text-sm text-muted-foreground">
					Removes your account and everything you saved. Export first if you
					want a copy.
				</p>
			</div>
			<AlertDialog
				open={open}
				onOpenChange={(next) => {
					if (busy) return;
					setOpen(next);
					setTyped("");
					setError("");
				}}
			>
				<AlertDialogTrigger
					render={
						<Button type="button" variant="destructive" className="h-11 px-5" />
					}
				>
					Delete my account
				</AlertDialogTrigger>
				<StickerAlertContent
					art={<TrashSticker className="size-24 -rotate-6" />}
					title="Delete your account?"
					description="Your bookmarks, collections and extension tokens go with it. There is no undo."
					error={error}
					busy={busy}
					confirmLabel={busy ? "Deleting..." : "Delete account"}
					confirmDisabled={typed.trim().toLowerCase() !== email}
					onConfirm={handleDelete}
				>
					<div className="flex flex-col gap-2">
						<Label
							htmlFor="delete-account"
							className="justify-center break-all"
						>
							Type {email} to confirm
						</Label>
						<Input
							id="delete-account"
							value={typed}
							onChange={(e) => setTyped(e.target.value)}
							autoComplete="off"
							autoCapitalize="off"
							spellCheck={false}
							className="h-12 rounded-full text-center"
						/>
					</div>
				</StickerAlertContent>
			</AlertDialog>
		</div>
	);
}

function SignOut() {
	const [busy, setBusy] = useState(false);
	const unsubscribe = useServerFn(unsubscribeDevice);

	async function handleSignOut() {
		setBusy(true);
		// The next person at this browser must not get these reminders. A failure
		// here must not keep anyone signed in.
		await disablePush((endpoint) => unsubscribe({ data: { endpoint } })).catch(
			() => {},
		);
		await authClient.signOut();
		// A full page load, not a router navigation: it throws away everything
		// cached in memory, so the next person to sign in sees none of it.
		window.location.assign("/sign-in");
	}

	return (
		<div className="flex flex-wrap items-center justify-between gap-4">
			<p className="text-sm text-muted-foreground">
				You will need to sign in again to get back in.
			</p>
			<Button
				type="button"
				variant="outline"
				onClick={handleSignOut}
				disabled={busy}
				className="h-11 px-5"
			>
				<LogOut aria-hidden="true" />
				{busy ? "Signing out..." : "Sign out"}
			</Button>
		</div>
	);
}
