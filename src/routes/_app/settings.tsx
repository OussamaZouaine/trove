import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { cn } from "cn";
import {
	Copy,
	Download,
	HardDrive,
	KeyRound,
	LogOut,
	type LucideIcon,
	Palette,
	Puzzle,
	RotateCcw,
	Sparkles,
	Trash2,
	UserRound,
	X,
} from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { Wordmark } from "#/components/app-sidebar";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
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
import { getStoredTheme, saveTheme, type Theme } from "#/lib/theme";
import {
	createApiToken,
	deleteApiToken,
	listApiTokens,
} from "#/server/api-tokens";
import { deleteAllBookmarks } from "#/server/bookmarks";
import { enrichPending, getEnrichStats } from "#/server/enrich";
import { exportBookmarks } from "#/server/export";

export const Route = createFileRoute("/_app/settings")({
	// Tokens and enrichment counts are independent, so load them together (and
	// reload after `router.invalidate()`, like every other loader in the app).
	loader: async () => {
		const [tokens, enrich] = await Promise.all([
			listApiTokens(),
			getEnrichStats(),
		]);
		return { tokens, enrich };
	},
	component: SettingsPage,
});

type SettingsSectionId =
	| "account"
	| "appearance"
	| "password"
	| "extension"
	| "enrich"
	| "data"
	| "sign-out";

// Sidebar entries in the Settings dialog: one per group, in the same order the
// page used to show them.
const SECTIONS: { id: SettingsSectionId; label: string; icon: LucideIcon }[] = [
	{ id: "account", label: "Account", icon: UserRound },
	{ id: "appearance", label: "Appearance", icon: Palette },
	{ id: "password", label: "Password", icon: KeyRound },
	{ id: "extension", label: "Browser extension", icon: Puzzle },
	{ id: "enrich", label: "Smart summaries", icon: Sparkles },
	{ id: "data", label: "Your data", icon: HardDrive },
	{ id: "sign-out", label: "Sign out", icon: LogOut },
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
	const activeSection =
		SECTIONS.find((section) => section.id === active) ?? SECTIONS[0];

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
				className="flex h-[calc(100dvh-2rem)] max-h-[720px] w-[calc(100vw-2rem)] max-w-[1040px] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-[1040px] md:grid md:grid-cols-[224px_minmax(0,1fr)]"
			>
				<aside className="hidden min-h-0 flex-col border-r border-border bg-sidebar md:flex">
					<div className="flex h-14 shrink-0 items-center border-b border-border/70 px-4">
						<Wordmark />
					</div>
					<nav aria-label="Settings" className="flex-1 overflow-y-auto p-3">
						<ul className="flex flex-col gap-0.5">
							{SECTIONS.map((section) => {
								const Icon = section.icon;
								const selected = section.id === active;
								return (
									<li key={section.id}>
										<button
											type="button"
											aria-current={selected ? "page" : undefined}
											onClick={() => setActive(section.id)}
											className={cn(
												"flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
												selected
													? "bg-accent font-semibold text-accent-foreground"
													: "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
											)}
										>
											<Icon
												className="size-[18px] shrink-0"
												aria-hidden="true"
											/>
											<span className="truncate">{section.label}</span>
										</button>
									</li>
								);
							})}
						</ul>
					</nav>
				</aside>

				<div className="flex min-h-0 min-w-0 flex-1 flex-col">
					<DialogDescription className="sr-only">
						Manage your account, appearance, browser extension, smart summaries,
						and data.
					</DialogDescription>

					{/* Top bar: the dialog title doubles as the breadcrumb. */}
					<header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-5 sm:px-6">
						<DialogTitle className="flex min-w-0 items-center gap-2 text-sm font-semibold tracking-tight">
							<span className="font-normal text-muted-foreground">
								Settings
							</span>
							<span className="text-muted-foreground/50" aria-hidden="true">
								/
							</span>
							<span className="truncate">{activeSection.label}</span>
						</DialogTitle>
						<DialogClose
							render={
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									className="-mr-1 text-muted-foreground hover:text-foreground"
								/>
							}
						>
							<X aria-hidden="true" />
							<span className="sr-only">Close settings</span>
						</DialogClose>
					</header>

					{/* Phones have no room for the left column, so the same entries
					    become a horizontally scrollable tab strip. Both navs are in
					    the DOM; `hidden md:flex` removes the unused one from the
					    accessibility tree as well as the screen. */}
					<nav
						aria-label="Settings sections"
						className="flex shrink-0 gap-1 overflow-x-auto border-b border-border px-3 py-2 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden"
					>
						{SECTIONS.map((section) => {
							const Icon = section.icon;
							const selected = section.id === active;
							return (
								<button
									key={section.id}
									type="button"
									aria-current={selected ? "page" : undefined}
									onClick={() => setActive(section.id)}
									className={cn(
										"flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
										selected
											? "bg-accent font-semibold text-accent-foreground"
											: "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
									)}
								>
									<Icon className="size-4 shrink-0" aria-hidden="true" />
									{section.label}
								</button>
							);
						})}
					</nav>

					{/* Keyed by section so switching starts the new section at the
					    top of its own scroll area. */}
					<div
						key={active}
						className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-8"
					>
						<div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
							<SettingsSection
								id={active}
								name={user.name}
								email={user.email}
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
}: {
	id: SettingsSectionId;
	name: string;
	email: string;
}) {
	switch (id) {
		case "account":
			return (
				<SettingsGroup
					title="Account"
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
					title="Appearance"
					description="Pick a theme for this device."
				>
					<ThemePicker />
				</SettingsGroup>
			);
		case "password":
			return (
				<SettingsGroup
					title="Password"
					description="Change it whenever you like."
				>
					<ChangePassword />
				</SettingsGroup>
			);
		case "extension":
			return (
				<SettingsGroup
					title="Browser extension"
					description="Save the page you are on without opening Trove."
				>
					<ApiTokens />
				</SettingsGroup>
			);
		case "enrich":
			return (
				<SettingsGroup
					title="Smart summaries"
					description="Summarize saved links and videos, and tag them automatically."
				>
					<EnrichPanel />
				</SettingsGroup>
			);
		case "data":
			return (
				<SettingsGroup
					title="Your data"
					description="It is yours. Take it with you."
				>
					<ExportData />
					<DeleteAllData />
				</SettingsGroup>
			);
		case "sign-out":
			return (
				<SettingsGroup
					title="Sign out"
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
	title,
	description,
	children,
}: {
	title: string;
	description: string;
	children: ReactNode;
}) {
	return (
		<section className="flex flex-col gap-4">
			<div className="flex flex-col gap-1">
				<h3 className="text-base font-semibold tracking-tight">{title}</h3>
				<p className="text-sm text-muted-foreground">{description}</p>
			</div>
			<div className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-5 sm:p-6">
				{children}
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
					className="h-11 rounded-lg"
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
					className="h-11 rounded-lg bg-muted"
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
					className="h-11 rounded-lg"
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
					className="h-11 rounded-lg"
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
					className="h-11 rounded-lg"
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
	{ value: "dark", label: "Dark", preview: "bg-[#25232b]" },
	{
		value: "system",
		label: "System",
		preview: "bg-linear-to-r from-white from-50% to-[#25232b] to-50%",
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
					className="group flex w-28 cursor-pointer flex-col gap-2 rounded-xl border-2 p-3 transition-colors has-checked:border-brand has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
				>
					<input
						type="radio"
						name="theme"
						value={t.value}
						checked={theme === t.value}
						onChange={() => choose(t.value)}
						className="sr-only"
					/>
					<span className={`h-12 rounded-md border ${t.preview}`} />
					<span className="text-sm font-medium group-has-checked:text-brand">
						{t.label}
					</span>
				</label>
			))}
		</fieldset>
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
						className="h-11 rounded-lg"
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
				<div className="flex flex-col gap-2 rounded-xl bg-brand-soft p-4">
					<p className="text-sm font-semibold">Your new token</p>
					<div className="flex flex-wrap items-center gap-2">
						<Input
							readOnly
							value={created}
							onFocus={(e) => e.currentTarget.select()}
							className="h-11 min-w-0 flex-1 rounded-lg font-mono text-xs"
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
					<ul className="divide-y border-y">
						{tokens.map((token) => (
							<li
								key={token.id}
								className="flex flex-wrap items-center justify-between gap-3 py-3"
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
					A token can save links and read your collections, nothing else. Treat
					it like a password.
				</p>
			</div>
		</div>
	);
}

// Runs the Gemini enrichment in small batches from Settings. One click is one
// server function call that awaits every item on the server, so the button
// stays busy until the batch finishes and then reloads the counters.
function EnrichPanel() {
	const router = useRouter();
	const { enrich } = Route.useLoaderData();
	const runEnrich = useServerFn(enrichPending);
	const [busy, setBusy] = useState<"pending" | "failed" | null>(null);
	const [message, setMessage] = useState("");
	const [error, setError] = useState("");
	// Matches the server default; kept small so one request doesn't run for
	// minutes when several videos are in the batch.
	const batch = 5;
	const { pending, done, failed, configured } = enrich;

	async function handleRun(retryFailed: boolean) {
		setBusy(retryFailed ? "failed" : "pending");
		setError("");
		setMessage("");
		try {
			const result = await runEnrich({
				data: { limit: batch, retryFailed },
			});
			const parts: string[] = [];
			if (result.enriched > 0) parts.push(`Summarized ${result.enriched}`);
			if (result.failed > 0) parts.push(`${result.failed} failed`);
			if (result.rateLimited) {
				parts.push("Gemini's rate limit was reached — try again in a minute");
			}
			setMessage(parts.join(" · ") || "Nothing to summarize.");
			await router.invalidate();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not summarize.");
		} finally {
			setBusy(null);
		}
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
					Add{" "}
					<code className="rounded bg-muted px-1 py-0.5 text-xs">
						GEMINI_API_KEY
					</code>{" "}
					to the server's environment to turn this on.
				</p>
			)}
			<div className="flex flex-wrap items-center gap-2">
				<Button
					type="button"
					variant="outline"
					onClick={() => handleRun(false)}
					disabled={!configured || pending === 0 || busy !== null}
					className="h-11 px-5"
				>
					<Sparkles aria-hidden="true" />
					{busy === "pending"
						? "Summarizing..."
						: pending > 0
							? `Summarize ${Math.min(batch, pending)} pending`
							: "Nothing pending"}
				</Button>
				{failed > 0 && (
					<Button
						type="button"
						variant="outline"
						onClick={() => handleRun(true)}
						disabled={!configured || busy !== null}
						className="h-11 px-5"
					>
						<RotateCcw aria-hidden="true" />
						{busy === "failed"
							? "Retrying..."
							: `Retry ${Math.min(batch, failed)} failed`}
					</Button>
				)}
			</div>
			{error && (
				<p role="alert" className="text-sm font-medium text-destructive">
					{error}
				</p>
			)}
			{message && (
				<output className="text-sm font-medium text-mint">{message}</output>
			)}
			<p className="text-xs text-muted-foreground">
				Each click summarizes up to {batch} bookmarks; videos take longer. For
				large batches run <code>pnpm enrich</code> in a terminal (add{" "}
				<code>--all</code> to keep going).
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
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Revoke this token?</AlertDialogTitle>
					<AlertDialogDescription>
						"{name}" stops working immediately. Any extension using it will need
						a new token.
					</AlertDialogDescription>
				</AlertDialogHeader>
				{error && (
					<p role="alert" className="text-sm font-medium text-destructive">
						{error}
					</p>
				)}
				<AlertDialogFooter>
					<AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
					{/* UI SDK actions don't close the dialog on click, so `handleDelete`
					    closes it only once the request succeeds. */}
					<AlertDialogAction
						variant="destructive"
						disabled={busy}
						onClick={handleDelete}
					>
						{busy ? "Revoking..." : "Revoke"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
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
			<div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-danger-soft p-4">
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
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Delete all bookmarks?</AlertDialogTitle>
							<AlertDialogDescription>
								Every saved bookmark will be permanently deleted. Your
								collections stay, but they will be empty. There is no undo, so
								export first if you might want them back.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<div className="flex flex-col gap-2">
							<Label htmlFor="confirm-delete">
								Type {CONFIRM_WORD} to confirm
							</Label>
							<Input
								id="confirm-delete"
								value={typed}
								onChange={(e) => setTyped(e.target.value)}
								autoComplete="off"
								autoCapitalize="off"
								spellCheck={false}
								className="h-11 rounded-lg"
							/>
							{error && (
								<p
									role="alert"
									className="text-sm font-medium text-destructive"
								>
									{error}
								</p>
							)}
						</div>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
							{/* UI SDK actions don't close the dialog on click; we close it
							    ourselves once the delete succeeds. */}
							<AlertDialogAction
								variant="destructive"
								disabled={!confirmed || busy}
								onClick={handleDelete}
							>
								{busy ? "Deleting..." : "Delete everything"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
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

function SignOut() {
	const router = useRouter();
	const [busy, setBusy] = useState(false);

	async function handleSignOut() {
		setBusy(true);
		await authClient.signOut();
		// The session cookie is gone, but the router still holds data loaded while
		// signed in. Invalidate, then go to the sign-in page (the `_app` guard
		// would redirect there on its own, this just skips a flash).
		await router.invalidate();
		await router.navigate({ to: "/sign-in" });
	}

	return (
		<div className="flex flex-wrap items-center justify-between gap-4">
			<p className="text-sm text-muted-foreground">
				You will need your email and password to get back in.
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
