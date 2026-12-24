import {
	createFileRoute,
	Link,
	redirect,
	useRouter,
} from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { z } from "zod";
import {
	BookmarkSticker,
	FolderSticker,
	SearchSticker,
	StarSticker,
} from "#/components/stickers";
import { Wordmark } from "#/components/trove-logo";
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
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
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
		<main className="flex min-h-screen bg-background">
			<BrandPanel />
			<div className="relative flex flex-1 items-center justify-center overflow-hidden p-6">
				{/* Scattered in the corners, clear of the form. Hidden on short or
				    narrow screens, where they would sit behind it. */}
				<div className="pointer-events-none hidden [@media(min-height:700px)]:sm:block">
					<BookmarkSticker className="absolute top-12 right-14 size-16 rotate-12" />
					<StarSticker className="absolute top-28 left-10 size-12 -rotate-12" />
					<FolderSticker className="absolute bottom-16 left-16 size-16 -rotate-6" />
					<SearchSticker className="absolute right-10 bottom-24 size-14 rotate-6" />
				</div>
				<div className="relative flex w-full max-w-sm flex-col gap-8">
					{/* The brand panel is hidden on small screens, so the logo moves here. */}
					<div className="-ml-2 lg:hidden">
						<Wordmark />
					</div>
					<div className="flex flex-col gap-2">
						<h1 className="font-display text-3xl font-black tracking-tight">
							Welcome back
						</h1>
						<p className="text-muted-foreground">
							Sign in to see everything you saved.
						</p>
					</div>
					{google && (
						<div className="flex flex-col gap-4">
							<Button
								type="button"
								variant="outline"
								disabled={busy}
								onClick={signInWithGoogle}
								className="h-11"
							>
								Continue with Google
							</Button>
							<p className="text-center text-sm text-muted-foreground">or</p>
						</div>
					)}
					<form onSubmit={handleSubmit} className="flex flex-col gap-5">
						<div className="flex flex-col gap-2">
							<Label htmlFor="email">Email</Label>
							<Input
								id="email"
								type="email"
								autoComplete="email"
								placeholder="you@example.com"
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
						<Button type="submit" disabled={busy} className="mt-1 h-11">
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

// The left half of the sign-in screen: logo, an illustration of two saved
// cards, and the tagline. Purely decorative, so it is hidden from screen
// readers and from small screens (`hidden lg:flex`).
function BrandPanel() {
	return (
		<aside
			aria-hidden="true"
			className="hidden basis-[44%] flex-col justify-between gap-10 bg-brand-soft p-12 lg:flex"
		>
			<div className="-ml-2">
				<Wordmark />
			</div>

			{/* Two cards drawn with divs, tilted with rotate utilities. The back one
			    is positioned absolutely so the front one can overlap it. */}
			<div className="relative mx-auto h-80 w-full max-w-lg">
				<div className="absolute top-0 right-0 h-56 w-80 rotate-3 overflow-hidden rounded-2xl bg-card shadow-sm">
					{/* Dark slab with a muted purple circle, like a video thumbnail. */}
					<div className="relative h-32 overflow-hidden bg-foreground">
						<div className="absolute -top-10 -right-10 size-40 rounded-full bg-brand/40" />
					</div>
					<div className="flex flex-col gap-2 p-4">
						<div className="h-2.5 w-24 rounded-full bg-muted" />
					</div>
				</div>
				<div className="absolute bottom-0 left-0 h-60 w-80 -rotate-4 overflow-hidden rounded-2xl bg-card shadow-sm">
					<div className="h-32 bg-mint-soft" />
					<div className="flex flex-col gap-3 p-4">
						<div className="h-4 w-14 rounded-full bg-brand-soft" />
						<div className="h-2.5 w-48 rounded-full bg-muted" />
					</div>
				</div>
			</div>

			<div className="flex flex-col gap-4">
				<p className="font-display text-5xl leading-[1.05] font-black tracking-tight">
					Close the tab.
					<br />
					Keep the find.
				</p>
				<p className="max-w-md text-lg text-muted-foreground">
					Save links and videos with a preview, and let your browser breathe.
				</p>
			</div>
		</aside>
	);
}
