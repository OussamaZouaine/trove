import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Download, LogOut } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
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
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { authClient } from "#/lib/auth-client";
import { getStoredTheme, saveTheme, type Theme } from "#/lib/theme";
import { CONFIRM_WORD, deleteAllBookmarks } from "#/server/bookmarks";
import { exportBookmarks } from "#/server/export";

export const Route = createFileRoute("/_app/settings")({
	component: SettingsPage,
});

function SettingsPage() {
	// CONCEPT: route context. The `_app` layout's `beforeLoad` returned `{ user }`
	// after checking the session, and every page inside it can read that here
	// without another request.
	const { user } = Route.useRouteContext();

	return (
		<div className="flex max-w-3xl flex-col gap-8">
			<header className="flex flex-col gap-1.5">
				<h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
				<p className="text-sm text-muted-foreground">
					Your account and how you sign in.
				</p>
			</header>

			{/* Sections are separated by hairlines (`divide-y`) instead of boxed in
			    cards, as in the design: each one has its label on the left and its
			    controls on the right. */}
			<div className="divide-y border-y">
				<Section
					title="Account"
					description="How you sign in and what we call you."
				>
					<AccountForm
						// `key` remounts the form when the saved name changes, so its
						// field starts from the new value without an effect to sync it.
						key={user.name}
						name={user.name}
						email={user.email}
					/>
				</Section>
				<Section title="Appearance" description="Pick a theme for this device.">
					<ThemePicker />
				</Section>
				<Section title="Password" description="Change it whenever you like.">
					<ChangePassword />
				</Section>
				<Section title="Your data" description="It is yours. Take it with you.">
					<div className="flex flex-col gap-5">
						<ExportData />
						<DeleteAllData />
					</div>
				</Section>
				<Section
					title="Sign out"
					description="End this session on this device."
				>
					<SignOut />
				</Section>
			</div>
		</div>
	);
}

// One settings row: label column + controls column. On a phone the two stack.
// The left column is a fixed width at `md` and up so every section's controls
// start at the same x, which is what makes the page look ordered.
function Section({
	title,
	description,
	children,
}: {
	title: string;
	description: string;
	children: ReactNode;
}) {
	return (
		<section className="grid gap-4 py-8 md:grid-cols-[15rem_1fr] md:gap-8">
			<div className="flex flex-col gap-1">
				<h2 className="text-base font-semibold tracking-tight">{title}</h2>
				<p className="text-sm text-muted-foreground">{description}</p>
			</div>
			<div>{children}</div>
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
// CONCEPT: shadcn's AlertDialog (Radix underneath). Unlike a normal dialog it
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
					<AlertDialogTrigger asChild>
						<Button type="button" variant="destructive" className="h-11 px-5">
							Delete everything
						</Button>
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
							{/* Radix closes the dialog on any Action click by default.
							    `preventDefault` keeps it open while the request runs; we
							    close it ourselves on success. */}
							<AlertDialogAction
								variant="destructive"
								disabled={!confirmed || busy}
								onClick={(event) => {
									event.preventDefault();
									handleDelete();
								}}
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
