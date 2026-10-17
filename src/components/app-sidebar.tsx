import { Link } from "@tanstack/react-router";
import { Folder, Gem, Home, Upload } from "lucide-react";

// The app's left navigation. It is shown from the `md` breakpoint up; on
// phones the layout renders a slim top bar instead (see routes/_app.tsx),
// because a 256px sidebar would eat most of a phone screen.
export function AppSidebar() {
	return (
		<aside className="hidden w-64 shrink-0 flex-col gap-6 border-r bg-sidebar px-4 py-6 md:flex">
			<Wordmark />
			<nav aria-label="Main" className="flex flex-col gap-0.5">
				<NavLink to="/" icon={<Home />}>
					All saved
				</NavLink>
				<NavLink to="/collections" icon={<Folder />} exact={false}>
					Collections
				</NavLink>
				<NavLink to="/import" icon={<Upload />}>
					Import
				</NavLink>
			</nav>
		</aside>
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
	children,
}: {
	to: "/" | "/collections" | "/import";
	icon: React.ReactNode;
	// `false` keeps the link highlighted on nested pages (/collections/5).
	exact?: boolean;
	children: React.ReactNode;
}) {
	return (
		<Link
			to={to}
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
