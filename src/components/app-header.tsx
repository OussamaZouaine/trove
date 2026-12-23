import { Link, useMatch, useRouterState } from "@tanstack/react-router";
import { Gem, Plus, Trash2 } from "lucide-react";
import { Fragment } from "react";
import { DeleteCollectionButton } from "#/components/delete-collection-button";
import { NewBookmarkDialog } from "#/components/new-bookmark-dialog";
import { NewCollectionDialog } from "#/components/new-collection-dialog";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "#/components/ui/breadcrumb";
import { Button } from "#/components/ui/button";
import { Separator } from "#/components/ui/separator";
import { SidebarTrigger } from "#/components/ui/sidebar";
import { useDigWaiting } from "#/hooks/use-dig-waiting";

// The bar across the top of the app shell. It stays put while the page scrolls
// (`sticky top-0`), so where you are and the page's main actions are always in
// reach. Left to right: the sidebar toggle (collapses on desktop, opens the
// drawer on phones), the breadcrumb, and the actions that belong to the current
// page.
//
// The inner box spans the full width beside the sidebar with the same side
// padding as <main> (see routes/_app.tsx), so the breadcrumb and actions line
// up with the page content at every screen size.
export function AppHeader() {
	return (
		<header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur supports-backdrop-filter:bg-background/70">
			<div className="flex h-14 w-full items-center gap-2 px-4 sm:px-6 lg:px-8">
				<SidebarTrigger className="-ml-2" />
				{/* The wrapper stretches vertical separators to the container height;
				    with a fixed h-4 that pulls the line to the top, so re-center it. */}
				<Separator
					orientation="vertical"
					className="mr-1 h-4 data-vertical:self-center"
				/>
				<Crumbs />
				<div className="flex shrink-0 items-center gap-2">
					<HeaderActions />
				</div>
			</div>
		</header>
	);
}

// CONCEPT: `useMatch` reads the data of ONE route from anywhere in the tree. With
// `shouldThrow: false` it returns undefined (instead of throwing) when that route
// is not the current page, which is how the header tells "am I on a collection's
// page?" and gets the collection's name from that page's loader.
function useCollectionPage() {
	const match = useMatch({
		from: "/_app/collections/$id",
		shouldThrow: false,
	});
	return match?.loaderData?.collection;
}

type Crumb = { label: string; to?: "/collections" };

function Crumbs() {
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const collection = useCollectionPage();

	// Built by hand from the URL instead of generated: there are only a handful of
	// pages, and a collection's crumb needs its name, which the URL doesn't have.
	let crumbs: Crumb[] = [];
	if (collection) {
		crumbs = [
			{ label: "Collections", to: "/collections" },
			{ label: collection.name },
		];
	} else if (pathname === "/") crumbs = [{ label: "All saved" }];
	else if (pathname === "/collections") crumbs = [{ label: "Collections" }];
	else if (pathname === "/import") crumbs = [{ label: "Import" }];
	else if (pathname === "/settings") crumbs = [{ label: "Settings" }];
	else if (pathname === "/dig") crumbs = [{ label: "Daily dig" }];
	else if (pathname === "/let-go") crumbs = [{ label: "Let go" }];

	return (
		// `min-w-0 flex-1` lets the breadcrumb take the free space and shrink, so a
		// long collection name is cut with an ellipsis instead of pushing the
		// actions off screen.
		<Breadcrumb className="min-w-0 flex-1">
			<BreadcrumbList className="flex-nowrap">
				{crumbs.map((crumb, index) => {
					const last = index === crumbs.length - 1;
					return (
						<Fragment key={crumb.label}>
							{/* On a phone only the current page is shown: the parent crumbs
							    are hidden below `sm`, there is no room for them. */}
							<BreadcrumbItem
								className={last ? "min-w-0" : "hidden sm:inline-flex"}
							>
								{last || !crumb.to ? (
									<BreadcrumbPage className="truncate font-medium">
										{crumb.label}
									</BreadcrumbPage>
								) : (
									<BreadcrumbLink render={<Link to={crumb.to} />}>
										{crumb.label}
									</BreadcrumbLink>
								)}
							</BreadcrumbItem>
							{!last && <BreadcrumbSeparator className="hidden sm:block" />}
						</Fragment>
					);
				})}
			</BreadcrumbList>
		</Breadcrumb>
	);
}

// The actions that belong to the current page: only the main ones, not every
// button. Each is self-contained (it brings its own dialog and state), so the
// header only decides WHICH to show. Pages without a main action show none.
function HeaderActions() {
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const collection = useCollectionPage();

	if (collection) {
		return (
			<>
				{/* Saves straight into this collection. */}
				<NewBookmarkDialog collectionId={collection.id} />
				<DeleteCollectionButton
					id={collection.id}
					name={collection.name}
					leaveAfterDelete
					trigger={
						<Button type="button" variant="outline" className="h-9 px-3">
							<Trash2 aria-hidden="true" />
							<span className="hidden sm:inline">Delete</span>
							<span className="sr-only sm:hidden">Delete collection</span>
						</Button>
					}
				/>
			</>
		);
	}
	if (pathname === "/collections") {
		return (
			<>
				<NewCollectionDialog>
					<Button type="button" size="sm" className="h-9 px-3">
						<Plus aria-hidden="true" />
						<span className="hidden sm:inline">New collection</span>
						<span className="sr-only sm:hidden">New collection</span>
					</Button>
				</NewCollectionDialog>
				{/* No visible trigger here; this instance only listens for the global
				    "N" shortcut so a bookmark can still be saved from this page. */}
				<NewBookmarkDialog showTrigger={false} />
			</>
		);
	}
	// The board has its own paste box, so only the "N" shortcut is needed there,
	// plus the quiet door to today's dig.
	return (
		<>
			{pathname === "/" && <DigEntry />}
			<NewBookmarkDialog showTrigger={false} />
		</>
	);
}

// Shown on the board only while cards are waiting, so it disappears once done.
function DigEntry() {
	const waiting = useDigWaiting();
	if (!waiting) return null;
	return (
		<Link
			to="/dig"
			className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-soft px-3 text-sm font-semibold text-brand"
		>
			<Gem className="size-4" aria-hidden="true" />
			{waiting === 1 ? "1 find waiting" : `${waiting} finds waiting`}
		</Link>
	);
}
