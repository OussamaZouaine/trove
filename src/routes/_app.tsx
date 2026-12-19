import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppHeader } from "#/components/app-header";
import { AppSidebar } from "#/components/app-sidebar";
import { SidebarInset, SidebarProvider } from "#/components/ui/sidebar";
import { getSession } from "#/server/auth";
import { getCollectionNames } from "#/server/collections";

// CONCEPT: layout route. The leading underscore in `_app` makes it "pathless":
// it adds NO segment to the URL, it only wraps every route inside the `_app/`
// folder with this shell. The nested route renders where <Outlet /> is. This is
// the TanStack Router equivalent of a Next.js `layout.tsx` inside a route
// group like `(app)`.
export const Route = createFileRoute("/_app")({
	// CONCEPT: `beforeLoad` runs before this route's (and every child's) loader
	// and can redirect. Here it is the login guard for every page inside `_app`:
	// no session means a redirect to /sign-in, remembering where the visitor was
	// headed. What it returns is merged into the route context, so child routes
	// can read `user` without asking again. Next.js equivalent: middleware.ts or
	// a check in a layout. It also runs on client-side navigations, so a session
	// that expired while the tab was open is noticed on the next click.
	beforeLoad: async ({ location }) => {
		const session = await getSession();
		if (!session) {
			throw redirect({
				to: "/sign-in",
				search: { redirect: location.href },
			});
		}
		return { user: session.user };
	},
	// Collection names for the sidebar quick-jump list and every card's
	// "Move to..." menu. A layout loader runs for all pages inside it, and
	// `router.invalidate()` refreshes it too, so a newly created collection shows
	// up right away.
	loader: () => getCollectionNames(),
	component: AppLayout,
});

function AppLayout() {
	const { user } = Route.useRouteContext();
	const collections = Route.useLoaderData();

	return (
		<SidebarProvider>
			<AppSidebar collections={collections} user={user} />
			<SidebarInset className="min-w-0">
				{/* Always-visible top bar: sidebar toggle, breadcrumb, and page actions. */}
				<AppHeader />
				{/* `min-w-0` on the flex parent above lets long titles shrink
				    instead of stretching the page sideways. Content is capped at 6xl
				    and centered (`mx-auto`) in the space beside the sidebar, so on a
				    wide monitor it isn't stuck to the left edge. All pages share this. */}
				<main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-8 lg:px-12 lg:py-10">
					<Outlet />
				</main>
			</SidebarInset>
		</SidebarProvider>
	);
}
