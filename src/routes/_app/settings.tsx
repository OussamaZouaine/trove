import { createFileRoute, useRouter } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { authClient } from "#/lib/auth-client";

export const Route = createFileRoute("/_app/settings")({
	component: SettingsPage,
});

function SettingsPage() {
	// CONCEPT: route context. The `_app` layout's `beforeLoad` returned `{ user }`
	// after checking the session, and every page inside it can read that here
	// without another request.
	const { user } = Route.useRouteContext();

	return (
		<div className="flex flex-col gap-8">
			<header className="flex flex-col gap-1.5">
				<h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
				<p className="text-sm text-muted-foreground">
					Your account and how you sign in.
				</p>
			</header>

			<section className="flex max-w-2xl flex-col gap-4 rounded-2xl border bg-card p-6">
				<h2 className="text-base font-semibold tracking-tight">Account</h2>
				<dl className="flex flex-col gap-3 text-sm">
					<div className="flex flex-col gap-0.5">
						<dt className="text-muted-foreground">Name</dt>
						<dd className="font-medium">{user.name}</dd>
					</div>
					<div className="flex flex-col gap-0.5">
						<dt className="text-muted-foreground">Email</dt>
						<dd className="font-medium">{user.email}</dd>
					</div>
				</dl>
			</section>

			<ChangePassword />
			<SignOut />
		</div>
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
		<section className="flex max-w-2xl flex-col gap-4 rounded-2xl border bg-card p-6">
			<h2 className="text-base font-semibold tracking-tight">Password</h2>
			<form onSubmit={handleSubmit} className="flex max-w-sm flex-col gap-4">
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
				{/* <output> has an implicit "status" role: announced politely. */}
				{done && (
					<output className="text-sm font-medium text-mint">
						Password changed. Other devices were signed out.
					</output>
				)}
				<Button type="submit" disabled={busy} className="h-11 w-fit px-5">
					{busy ? "Saving..." : "Change password"}
				</Button>
			</form>
		</section>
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
		<section className="flex max-w-2xl flex-col gap-3 rounded-2xl border bg-card p-6">
			<h2 className="text-base font-semibold tracking-tight">Sign out</h2>
			<p className="text-sm text-muted-foreground">
				You will need your email and password to get back in.
			</p>
			<Button
				type="button"
				variant="outline"
				onClick={handleSignOut}
				disabled={busy}
				className="h-11 w-fit px-5"
			>
				<LogOut aria-hidden="true" />
				{busy ? "Signing out..." : "Sign out"}
			</Button>
		</section>
	);
}
