import {
	createFileRoute,
	Link,
	redirect,
	useRouter,
} from "@tanstack/react-router";
import { type FormEvent, useEffect, useState } from "react";
import { z } from "zod";
import { SignInShow } from "#/components/sign-in-show";
import {
	BookmarkSticker,
	FolderSticker,
	SearchSticker,
	StarSticker,
} from "#/components/stickers";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { SIGN_IN_ERRORS } from "#/lib/access";
import { authClient } from "#/lib/auth-client";
import { getSignInOptions } from "#/server/access";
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
	// Set by Better Auth when it refuses a Google sign-in.
	error: z.string().optional().catch(undefined),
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
	loader: () => getSignInOptions(),
	component: SignInPage,
});

function SignInPage() {
	const router = useRouter();
	const { redirect: redirectTo, error: refusal } = Route.useSearch();
	const { google } = Route.useLoaderData();
	const [error, setError] = useState(
		// `hasOwn`: the code comes from the URL, and a plain object also "has"
		// keys like `constructor`.
		refusal
			? Object.hasOwn(SIGN_IN_ERRORS, refusal)
				? SIGN_IN_ERRORS[refusal]
				: "Google sign-in failed. Try again."
			: "",
	);
	const [busy, setBusy] = useState(false);

	// Pressing Back on Google's page can restore this one from the browser's
	// back/forward cache, buttons still disabled.
	useEffect(() => {
		const revive = (event: PageTransitionEvent) => {
			if (event.persisted) setBusy(false);
		};
		window.addEventListener("pageshow", revive);
		return () => window.removeEventListener("pageshow", revive);
	}, []);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError("");
		setBusy(true);
		// Read the form itself, not React state: after a full page load (sign out
		// does one) the browser can autofill before React is running, so state
		// would stay empty behind filled-looking boxes.
		const fields = new FormData(event.currentTarget);
		// Better Auth's client returns `{ data, error }` instead of throwing.
		const { error: failure } = await authClient.signIn.email({
			email: String(fields.get("email")),
			password: String(fields.get("password")),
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

	// Leaves for Google and comes back to `callbackURL` (or `errorCallbackURL`).
	async function signInWithGoogle() {
		setError("");
		setBusy(true);
		const { error: failure } = await authClient.signIn.social({
			provider: "google",
			callbackURL: redirectTo ?? "/",
			// Keep the destination, so a second try still lands there.
			errorCallbackURL: redirectTo
				? `/sign-in?redirect=${encodeURIComponent(redirectTo)}`
				: "/sign-in",
		});
		if (failure) {
			setError("Google sign-in failed. Try again.");
			setBusy(false);
		}
	}

	return (
		<main className="flex min-h-screen flex-col bg-background lg:flex-row">
			<SignInShow />
			<div className="relative flex flex-1 items-center justify-center overflow-hidden px-6 py-6 lg:py-10">
				{/* Scattered in the corners, clear of the form. Hidden on short or
				    narrow screens, where they would sit behind it. */}
				<div className="pointer-events-none hidden [@media(min-height:700px)]:sm:block">
					<BookmarkSticker className="absolute top-12 right-14 size-16 rotate-12" />
					<StarSticker className="absolute top-28 left-10 size-12 -rotate-12" />
					<FolderSticker className="absolute bottom-16 left-16 size-16 -rotate-6" />
					<SearchSticker className="absolute right-10 bottom-24 size-14 rotate-6" />
				</div>
				<div className="relative flex w-full max-w-sm flex-col gap-5 lg:gap-7">
					<div className="flex flex-col gap-2">
						<h1 className="font-display text-3xl font-black tracking-tight">
							Welcome back
						</h1>
						<p className="text-muted-foreground">Your finds are waiting.</p>
					</div>
					{google && (
						<div className="flex flex-col gap-4">
							{/* White in both themes, as Google's mark is drawn for it. */}
							<Button
								type="button"
								variant="outline"
								disabled={busy}
								onClick={signInWithGoogle}
								className="h-12 gap-2.5 bg-white font-semibold text-poster-ink hover:bg-white/90 hover:text-poster-ink dark:bg-white dark:hover:bg-white/90"
							>
								<GoogleIcon />
								Continue with Google
							</Button>
							<div className="flex items-center gap-3 text-sm text-muted-foreground">
								<span className="h-px flex-1 bg-border" />
								or
								<span className="h-px flex-1 bg-border" />
							</div>
						</div>
					)}
					{/* `post`: a press before React is running submits natively, and
					    the default GET would put the password in the URL. */}
					<form
						method="post"
						onSubmit={handleSubmit}
						className="flex flex-col gap-5"
					>
						<div className="flex flex-col gap-2">
							<Label htmlFor="email">Email</Label>
							<Input
								id="email"
								name="email"
								type="email"
								autoComplete="email"
								placeholder="you@example.com"
								required
								// Focus the first field: signing in is the only thing to do here.
								autoFocus
								className="h-12 px-5"
							/>
						</div>
						<div className="flex flex-col gap-2">
							<Label htmlFor="password">Password</Label>
							<Input
								id="password"
								name="password"
								type="password"
								autoComplete="current-password"
								required
								className="h-12 px-5"
							/>
						</div>
						{/* role="alert" makes screen readers announce the error. */}
						{error && (
							<p role="alert" className="text-sm font-medium text-destructive">
								{error}
							</p>
						)}
						<Button
							type="submit"
							disabled={busy}
							className="mt-1 h-12 bg-brand font-semibold text-background hover:bg-brand/90"
						>
							{busy ? "Signing in..." : "Sign in"}
						</Button>
					</form>
					<Link
						to="/privacy"
						className="w-fit self-center text-sm text-muted-foreground underline"
					>
						Privacy
					</Link>
				</div>
			</div>
		</main>
	);
}

// Google's "G", in its own colours (their branding rules don't allow others).
function GoogleIcon() {
	return (
		<svg viewBox="0 0 48 48" aria-hidden="true" className="size-5">
			<path
				fill="#EA4335"
				d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
			/>
			<path
				fill="#4285F4"
				d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
			/>
			<path
				fill="#FBBC05"
				d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
			/>
			<path
				fill="#34A853"
				d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
			/>
		</svg>
	);
}
