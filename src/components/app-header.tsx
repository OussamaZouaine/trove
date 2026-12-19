import { Link, useMatch, useRouterState } from "@tanstack/react-router";
import { Menu, Plus, Trash2 } from "lucide-react";
import { Fragment, useState } from "react";
import { NavLinks, SettingsLink, Wordmark } from "#/components/app-sidebar";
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
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "#/components/ui/sheet";

// The bar across the top of the app shell. It stays put while the page scrolls
// (`sticky top-0`), so where you are and the page's main actions are always in
// reach. Left to right: the phone menu button, the breadcrumb, and the actions
// that belong to the current page.
//
// The inner box has the same max width and side padding as <main> (see
// routes/_app.tsx), so the breadcrumb lines up with the page content below it.
export function AppHeader() {
	return (
		<header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur supports-backdrop-filter:bg-background/70">
			<div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4 sm:px-8 lg:px-12">
				<MobileMenu />
				<Crumbs />
				<div className="flex shrink-0 items-center gap-2">
					<HeaderActions />
				</div>
			</div>
		</header>
	);
}

// The sidebar is hidden below `md`, so phones get its links in a slide-over
// drawer (shadcn's Sheet, UI SDK Dialog underneath: focus is trapped inside,
// Escape and a tap outside close it, screen readers announce it as a dialog).
function MobileMenu() {
	const [open, setOpen] = useState(false);

	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						className="-ml-2 md:hidden"
						aria-label="Open menu"
					/>
				}
			>
				<Menu aria-hidden="true" />
			</SheetTrigger>
			<SheetContent side="left" className="w-72 gap-6 p-4">
				<SheetHeader className="p-0">
					{/* The dialog gives screen readers a title and description; the logo
					    is what people see, so these are for screen readers only. */}
					<SheetTitle className="sr-only">Menu</SheetTitle>
					<SheetDescription className="sr-only">
						Go to another page
					</SheetDescription>
					<Wordmark />
				</SheetHeader>
				<nav aria-label="Main" className="flex flex-col gap-0.5">
					<NavLinks onNavigate={() => setOpen(false)} />
					<SettingsLink onNavigate={() => setOpen(false)} />
				</nav>
			</SheetContent>
		</Sheet>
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
	if (pathname === "/") return <NewBookmarkDialog />;
	if (pathname === "/collections") {
		return (
			<NewCollectionDialog>
				<Button type="button" size="sm" className="h-9 px-3">
					<Plus aria-hidden="true" />
					<span className="hidden sm:inline">New collection</span>
					<span className="sr-only sm:hidden">New collection</span>
				</Button>
			</NewCollectionDialog>
		);
	}
	return null;
}
