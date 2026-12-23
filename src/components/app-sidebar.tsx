import { Link, useRouterState } from "@tanstack/react-router";
import {
	Archive,
	Folder,
	FolderOpen,
	Gem,
	Home,
	Plus,
	Search,
	Settings,
	Upload,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NewCollectionDialog } from "#/components/new-collection-dialog";
import { TroveMark } from "#/components/trove-logo";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupAction,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuBadge,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarRail,
	useSidebar,
} from "#/components/ui/sidebar";
import { useDigWaiting } from "#/hooks/use-dig-waiting";

export type SidebarCollection = { id: number; name: string };
export type SidebarUser = { name: string; email: string };

// The app's collapsible navigation sidebar (shadcn Sidebar on the UI SDK base).
// Desktop collapses down to an icon rail (`Cmd/Ctrl + B`, header button, or the
// edge rail) with tooltips on every item; phones automatically get a slide-over
// Sheet drawer handled by `Sidebar` itself.
export function AppSidebar({
	collections,
	user,
	onSearch,
}: {
	collections: SidebarCollection[];
	user: SidebarUser;
	// Opens the command palette owned by the `_app` layout (also Cmd/Ctrl + K).
	onSearch: () => void;
}) {
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const { isMobile, setOpenMobile } = useSidebar();
	const shortcut = useModKeyLabel();
	const waiting = useDigWaiting();

	// On phones, close the slide-over drawer after choosing a destination so the
	// new page isn't hidden behind it. Opening search from the drawer closes it
	// too: the palette is its own dialog and should not sit over the drawer.
	const closeOnMobile = () => {
		if (isMobile) setOpenMobile(false);
	};

	const initials = getInitials(user.name, user.email);

	return (
		<Sidebar collapsible="icon">
			<SidebarHeader className="h-14 justify-center border-b border-sidebar-border/70 px-2">
				<SidebarMenu>
					<SidebarMenuItem>
						<SidebarMenuButton
							size="lg"
							tooltip="Trove"
							className="h-10 hover:bg-transparent active:bg-transparent group-data-[collapsible=icon]:justify-center"
							render={<Link to="/" onClick={closeOnMobile} />}
						>
							<TroveMark className="size-7 shrink-0" />
							<span className="text-xl font-semibold tracking-tight">
								Trove
							</span>
						</SidebarMenuButton>
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarHeader>

			<SidebarContent>
				{/* Search sits on its own above the Library group, spaced like the
				    Library and Collections groups, and looks like the app's search
				    inputs. It is a button, not a live field: clicking it (or
				    Cmd/Ctrl+K) opens the palette where typing happens. */}
				<SidebarGroup>
					<SidebarGroupContent>
						<SidebarMenu>
							<SidebarMenuItem>
								<SidebarMenuButton
									type="button"
									tooltip="Search"
									aria-label="Search bookmarks"
									onClick={() => {
										closeOnMobile();
										onSearch();
									}}
									className="h-8 gap-2 rounded-2xl border border-transparent bg-input/50 px-2.5 text-muted-foreground hover:bg-input/80 hover:text-sidebar-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 active:bg-input active:text-sidebar-foreground"
								>
									<Search aria-hidden="true" />
									<span className="flex-1 truncate text-sm group-data-[collapsible=icon]:hidden">
										Search...
									</span>
									<kbd className="inline-flex h-5 shrink-0 items-center rounded-md border border-sidebar-border/70 bg-background/40 px-1.5 font-sans text-[11px] font-medium text-sidebar-foreground/60 tabular-nums group-data-[collapsible=icon]:hidden">
										{shortcut}
									</kbd>
								</SidebarMenuButton>
							</SidebarMenuItem>
						</SidebarMenu>
					</SidebarGroupContent>
				</SidebarGroup>

				<SidebarGroup>
					<SidebarGroupLabel>Library</SidebarGroupLabel>
					<SidebarGroupContent>
						<SidebarMenu>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="All saved"
									isActive={pathname === "/"}
									render={<Link to="/" onClick={closeOnMobile} />}
								>
									<Home aria-hidden="true" />
									<span>All saved</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="Collections"
									isActive={pathname === "/collections"}
									render={<Link to="/collections" onClick={closeOnMobile} />}
								>
									<Folder aria-hidden="true" />
									<span>Collections</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="Import"
									isActive={pathname === "/import"}
									render={<Link to="/import" onClick={closeOnMobile} />}
								>
									<Upload aria-hidden="true" />
									<span>Import</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="Daily dig"
									isActive={pathname === "/dig"}
									render={<Link to="/dig" onClick={closeOnMobile} />}
								>
									<Gem aria-hidden="true" />
									<span>Daily dig</span>
								</SidebarMenuButton>
								{waiting > 0 && <SidebarMenuBadge>{waiting}</SidebarMenuBadge>}
							</SidebarMenuItem>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="Let go"
									isActive={pathname === "/let-go"}
									render={<Link to="/let-go" onClick={closeOnMobile} />}
								>
									<Archive aria-hidden="true" />
									<span>Let go</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
						</SidebarMenu>
					</SidebarGroupContent>
				</SidebarGroup>

				{/* Quick-jump list of collections. Hidden in icon-rail mode so the
				    collapsed rail stays compact and scannable. */}
				<SidebarGroup className="group-data-[collapsible=icon]:hidden">
					<SidebarGroupLabel>Collections</SidebarGroupLabel>
					<NewCollectionDialog>
						<SidebarGroupAction
							type="button"
							title="New collection"
							aria-label="New collection"
						>
							<Plus aria-hidden="true" />
						</SidebarGroupAction>
					</NewCollectionDialog>
					<SidebarGroupContent>
						<SidebarMenu>
							{collections.length === 0 ? (
								<SidebarMenuItem>
									<p className="px-3 py-1.5 text-xs text-muted-foreground">
										No collections yet
									</p>
								</SidebarMenuItem>
							) : (
								collections.map((collection) => {
									const isActive = pathname === `/collections/${collection.id}`;
									const Icon = isActive ? FolderOpen : Folder;
									return (
										<SidebarMenuItem key={collection.id}>
											<SidebarMenuButton
												isActive={isActive}
												render={
													<Link
														to="/collections/$id"
														params={{ id: String(collection.id) }}
														onClick={closeOnMobile}
													/>
												}
											>
												<Icon aria-hidden="true" />
												<span>{collection.name}</span>
											</SidebarMenuButton>
										</SidebarMenuItem>
									);
								})
							)}
						</SidebarMenu>
					</SidebarGroupContent>
				</SidebarGroup>
			</SidebarContent>

			<SidebarFooter className="border-t border-sidebar-border/70">
				<SidebarMenu>
					<SidebarMenuItem>
						<SidebarMenuButton
							tooltip="Settings"
							isActive={pathname === "/settings"}
							render={<Link to="/settings" onClick={closeOnMobile} />}
						>
							<Settings aria-hidden="true" />
							<span>Settings</span>
						</SidebarMenuButton>
					</SidebarMenuItem>
					<SidebarMenuItem>
						<SidebarMenuButton
							size="lg"
							tooltip={user.name || user.email}
							render={<Link to="/settings" onClick={closeOnMobile} />}
						>
							<span
								aria-hidden="true"
								className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-xs font-semibold text-brand"
							>
								{initials}
							</span>
							<div className="grid flex-1 text-left text-sm leading-tight">
								<span className="truncate font-medium">{user.name}</span>
								<span className="truncate text-xs text-muted-foreground">
									{user.email}
								</span>
							</div>
						</SidebarMenuButton>
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarFooter>

			<SidebarRail />
		</Sidebar>
	);
}

// The shortcut keycap in the sidebar: "⌘K" on Apple platforms, "Ctrl K"
// elsewhere. Read after mount so server and first client render agree, then
// the label switches on Macs without a hydration mismatch.
function useModKeyLabel(): string {
	const [label, setLabel] = useState("Ctrl K");
	useEffect(() => {
		if (/Mac|iPhone|iPad|iPod/i.test(navigator.platform)) setLabel("⌘K");
	}, []);
	return label;
}

function getInitials(name: string, email: string): string {
	const source = name.trim() || email.trim();
	if (!source) return "T";
	const parts = source.split(/\s+/).filter(Boolean);
	if (parts.length >= 2) {
		return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
	}
	return source.slice(0, 2).toUpperCase();
}
