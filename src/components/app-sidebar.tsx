import { Link } from "@tanstack/react-router";
import { Folder, Gem, Home, Settings, Upload } from "lucide-react";

// The app's left navigation. It is shown from the `md` breakpoint up; on
// phones the app header (`app-header.tsx`) offers the same links in a drawer,
// because a 256px sidebar would eat most of a phone screen.
export function AppSidebar() {
	return (
		// CSS trick: `sticky top-0 h-screen self-start` pins the sidebar to the
		// window and gives it exactly the screen's height. Without it the flex
		// parent stretches the sidebar to the full height of the page, so on a long
		// page (the board) `mt-auto` pushed Settings thousands of pixels down,
		// out of sight. `overflow-y-auto` keeps the links reachable on a very short
		// window.
		<aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-6 self-start overflow-y-auto border-r bg-sidebar px-4 py-6 md:flex">
			<Wordmark />
			<nav aria-label="Main" className="flex flex-col gap-0.5">
				<NavLinks />
			</nav>
			{/* `mt-auto` pushes Settings to the bottom of the column, away from the
			    everyday destinations (as in the design). */}
			<nav aria-label="Account" className="mt-auto flex flex-col gap-0.5">
				<SettingsLink />
			</nav>
		</aside>
	);
}

// The three destinations, shared by the sidebar and the phone menu so they can
// never drift apart. `onNavigate` lets the phone menu close itself on a tap.
export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
	return (
		<>
			<NavLink to="/" icon={<Home />} onNavigate={onNavigate}>
				All saved
			</NavLink>
			<NavLink
				to="/collections"
				icon={<Folder />}
				exact={false}
				onNavigate={onNavigate}
			>
				Collections
			</NavLink>
			<NavLink to="/import" icon={<Upload />} onNavigate={onNavigate}>
				Import
			</NavLink>
		</>
	);
}

export function SettingsLink({ onNavigate }: { onNavigate?: () => void }) {
	return (
		<NavLink to="/settings" icon={<Settings />} onNavigate={onNavigate}>
			Settings
		</NavLink>
	);
}

// Logo mark + name. Reused by the phone menu drawer.
export function Wordmark() {
	return (
		<div className="flex items-center gap-2.5 px-2">
			<span className="flex size-7 items-center justify-center rounded-lg bg-brand text-white">
				<Gem className="size-4" aria-hidden="true" />
			</span>
			<span className="text-xl font-semibold tracking-tight">Trove</span>
		</div>
	);
}

// CONCEPT: `Link` is TanStack Router's <a>. It does client-side navigation and
// type-checks `to` against your real routes, so a typo is a compile error.
// `activeProps` are merged in only while the link's route is the current one,
// which is how we highlight the page you are on (no manual path comparison).
function NavLink({
	to,
	icon,
	exact = true,
	onNavigate,
	children,
}: {
	to: "/" | "/collections" | "/import" | "/settings";
	icon: React.ReactNode;
	// `false` keeps the link highlighted on nested pages (/collections/5).
	exact?: boolean;
	onNavigate?: () => void;
	children: React.ReactNode;
}) {
	return (
		<Link
			to={to}
			onClick={onNavigate}
			className="flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground [&_svg]:size-[18px]"
			activeProps={{
				className: "bg-accent font-semibold text-accent-foreground",
			}}
			// `exact` so "/" is only active on the home page, not on every URL
			// that starts with "/". `includeSearch: false` ignores the query string,
			// so "All saved" stays highlighted while a type filter (`?kind=...`) is on.
			activeOptions={{ exact, includeSearch: false }}
		>
			{icon}
			{children}
		</Link>
	);
}
