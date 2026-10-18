import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { z } from "zod";
import { Wordmark } from "#/components/app-sidebar";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { authClient } from "#/lib/auth-client";
import { getSession } from "#/server/auth";

// Where to go after signing in. It comes from the URL (`?redirect=/collections`),
// so it is untrusted: only a path on THIS site is accepted. A value like
// `https://evil.example` or `//evil.example` would turn the sign-in page into an
// "open redirect" (a trusted link that bounces people to another site).
const searchSchema = z.object({
	redirect: z
		.string()
		.refine((path) => path.startsWith("/") && !path.startsWith("//"))
		.optional()
		.catch(undefined),
});

// CONCEPT: this route sits OUTSIDE the pathless `_app` layout, so it renders
// without the sidebar, and the `_app` login guard doesn't apply to it (which
// would otherwise redirect to itself forever).
export const Route = createFileRoute("/sign-in")({
	validateSearch: searchSchema,
	// Already signed in? Skip the form.
	beforeLoad: async ({ search }) => {
		if (await getSession()) throw redirect({ to: search.redirect ?? "/" });
	},
	component: SignInPage,
});

function SignInPage() {
	const router = useRouter();
	const { redirect: redirectTo } = Route.useSearch();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError("");
		setBusy(true);
		// Better Auth's client returns `{ data, error }` instead of throwing.
		const { error: failure } = await authClient.signIn.email({
			email,
			password,
		});
		if (failure) {
			// One message for "no such email" and "wrong password", on purpose: it
			// must not reveal which emails have an account.
			setError(
				failure.status === 429
					? "Too many attempts. Wait a moment and try again."
					: "Wrong email or password.",
			);
			setBusy(false);
			return;
		}
		// The cookie is set, but the router still holds the old "logged out" loader
		// data, so refresh it before navigating (the `_app` guard then lets us in).
		await router.invalidate();
		await router.navigate({ to: redirectTo ?? "/" });
	}

	return (
		<main className="flex min-h-screen items-center justify-center bg-sidebar p-4">
			<div className="flex w-full max-w-sm flex-col gap-6 rounded-2xl border bg-card p-8">
				<Wordmark />
				<div className="flex flex-col gap-1.5">
					<h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
					<p className="text-sm text-muted-foreground">
						Your saved links are private. Sign in to see them.
					</p>
				</div>
				<form onSubmit={handleSubmit} className="flex flex-col gap-4">
					<div className="flex flex-col gap-2">
						<Label htmlFor="email">Email</Label>
						<Input
							id="email"
							type="email"
							autoComplete="email"
							required
							// Focus the first field: signing in is the only thing to do here.
							autoFocus
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							className="h-11"
						/>
					</div>
					<div className="flex flex-col gap-2">
						<Label htmlFor="password">Password</Label>
						<Input
							id="password"
							type="password"
							autoComplete="current-password"
							required
							value={password}
							onChange={(e) => setPassword(e.target.value)}
							className="h-11"
						/>
					</div>
					{/* role="alert" makes screen readers announce the error. */}
					{error && (
						<p role="alert" className="text-sm font-medium text-destructive">
							{error}
						</p>
					)}
					<Button type="submit" disabled={busy} className="h-11">
						{busy ? "Signing in..." : "Sign in"}
					</Button>
				</form>
			</div>
		</main>
	);
}
