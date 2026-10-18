import { Link } from "@tanstack/react-router";
import { Folder, Gem, Home, Menu, Settings, Upload, X } from "lucide-react";
import { useEffect, useState } from "react";

// The app's left navigation. It is shown from the `md` breakpoint up; on
// phones the layout renders a slim top bar instead (`MobileTopBar` below),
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
function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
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

function SettingsLink({ onNavigate }: { onNavigate?: () => void }) {
	return (
		<NavLink to="/settings" icon={<Settings />} onNavigate={onNavigate}>
			Settings
		</NavLink>
	);
}

// Phone-only top bar: logo on the left, a menu button on the right that drops
// the same links down. Without it a phone had no way to reach Collections or
// Import, since the sidebar is hidden below `md`.
export function MobileTopBar() {
	const [open, setOpen] = useState(false);

	// Escape closes the menu (keyboard users expect it). The listener only exists
	// while the menu is open.
	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setOpen(false);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open]);

	return (
		// `relative` is the anchor for the absolutely positioned menu panel.
		<header className="relative flex h-14 items-center justify-between border-b px-2 md:hidden">
			<Wordmark />
			<button
				type="button"
				aria-label={open ? "Close menu" : "Open menu"}
				aria-expanded={open}
				aria-controls="mobile-menu"
				onClick={() => setOpen(!open)}
				className="flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground [&_svg]:size-5"
			>
				{open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
			</button>
			{open && (
				<nav
					id="mobile-menu"
					aria-label="Main"
					className="absolute inset-x-0 top-full z-30 flex flex-col gap-0.5 border-b bg-background p-2 shadow-lg"
				>
					<NavLinks onNavigate={() => setOpen(false)} />
					<SettingsLink onNavigate={() => setOpen(false)} />
				</nav>
			)}
		</header>
	);
}

// Logo mark + name. Reused by the mobile top bar.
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
