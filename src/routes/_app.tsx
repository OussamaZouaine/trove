import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppSidebar, Wordmark } from "#/components/app-sidebar";
import { getCollectionNames } from "#/server/collections";

// CONCEPT: layout route. The leading underscore in `_app` makes it "pathless":
// it adds NO segment to the URL, it only wraps every route inside the `_app/`
// folder with this shell. The nested route renders where <Outlet /> is. This is
// the TanStack Router equivalent of a Next.js `layout.tsx` inside a route
// group like `(app)`.
export const Route = createFileRoute("/_app")({
	// Collection names for every card's "Move to..." menu. A layout loader runs
	// for all pages inside it, and `router.invalidate()` refreshes it too, so a
	// newly created collection shows up in the menus right away.
	loader: () => getCollectionNames(),
	component: AppLayout,
});

function AppLayout() {
	return (
		<div className="flex min-h-screen">
			<AppSidebar />
			<div className="flex min-w-0 flex-1 flex-col">
				{/* Mobile-only top bar, hidden once the sidebar appears. */}
				<header className="flex h-14 items-center border-b px-2 md:hidden">
					<Wordmark />
				</header>
				{/* `min-w-0` on the flex parent above lets long titles shrink
				    instead of stretching the page sideways. Content is capped at 6xl
					    and centered (`mx-auto`) in the space beside the sidebar, so on a
					    wide monitor it isn't stuck to the left edge. All pages share this.
				    */}
				<main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-8 lg:px-12 lg:py-10">
					<Outlet />
				</main>
			</div>
		</div>
	);
}
