import { Link, useRouterState } from "@tanstack/react-router";
import { cn } from "cn";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { NewCollectionDialog } from "#/components/collection-dialog";
import {
	BalloonSticker,
	BoxSticker,
	ClockSticker,
	FaceSticker,
	FolderSticker,
	GearSticker,
	GemSticker,
	HomeSticker,
	NewsSticker,
	SearchSticker,
	StarSticker,
} from "#/components/stickers";
import { logoPlay, TroveMark, TroveWord } from "#/components/trove-logo";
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
import { useQueueCount } from "#/hooks/use-queue";

export type SidebarCollection = {
	id: number;
	name: string;
	color: string | null;
};
export type SidebarUser = { name: string; email: string; role: string };

// Shared by every row: a big sticker that tilts on hover and stays tilted on a
// white pill when current. The `!` beats the icon-rail padding the base
// component forces, which would squeeze the sticker to 16px.
const itemClass =
	"h-10 gap-2.5 rounded-full px-2.5 font-semibold group-data-[collapsible=icon]:p-0.5! data-active:bg-card data-active:font-bold data-active:shadow-(--card-shadow) dark:data-active:bg-sidebar-accent [&_svg]:size-6.5 motion-safe:[&_svg]:transition-transform motion-safe:hover:[&_svg]:-rotate-8 data-active:[&_svg]:-rotate-8";
const labelClass = "font-display text-xs font-black";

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
	const queued = useQueueCount();

	// On phones, close the slide-over drawer after choosing a destination so the
	// new page isn't hidden behind it. Opening search from the drawer closes it
	// too: the palette is its own dialog and should not sit over the drawer.
	const closeOnMobile = () => {
		if (isMobile) setOpenMobile(false);
	};

	return (
		<Sidebar collapsible="icon">
			<SidebarHeader className="h-14 justify-center border-b border-sidebar-border/70 px-2">
				<SidebarMenu>
					<SidebarMenuItem>
						<SidebarMenuButton
							size="lg"
							tooltip="Trove"
							className="h-11 overflow-visible px-1.5 hover:bg-transparent active:bg-transparent group-data-[collapsible=icon]:justify-center [&_svg]:size-9"
							render={<Link to="/" onClick={closeOnMobile} />}
							{...logoPlay}
						>
							<TroveMark className="size-9 shrink-0 group-data-[collapsible=icon]:size-8!" />
							{/* The button truncates its last span, which would clip
							    the hopping letters. */}
							<TroveWord className="overflow-visible! font-display text-2xl font-black tracking-tight" />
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
									className={cn(
										itemClass,
										"bg-card font-medium text-muted-foreground shadow-(--card-shadow) hover:bg-card hover:text-sidebar-foreground",
									)}
								>
									<SearchSticker />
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
					<SidebarGroupLabel className={labelClass}>Library</SidebarGroupLabel>
					<SidebarGroupContent>
						<SidebarMenu>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="Today"
									className={itemClass}
									isActive={pathname === "/today"}
									render={<Link to="/today" onClick={closeOnMobile} />}
								>
									<NewsSticker />
									<span>Today</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="All saved"
									className={itemClass}
									isActive={pathname === "/"}
									render={<Link to="/" onClick={closeOnMobile} />}
								>
									<HomeSticker />
									<span>All saved</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="Later"
									className={itemClass}
									isActive={pathname === "/later"}
									render={<Link to="/later" onClick={closeOnMobile} />}
								>
									<ClockSticker />
									<span>Later</span>
								</SidebarMenuButton>
								{queued > 0 && (
									<SidebarMenuBadge className="top-2.5! right-2 rounded-full bg-muted font-extrabold">
										{queued}
									</SidebarMenuBadge>
								)}
							</SidebarMenuItem>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="Collections"
									className={itemClass}
									isActive={pathname === "/collections"}
									render={<Link to="/collections" onClick={closeOnMobile} />}
								>
									<FolderSticker />
									<span>Collections</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="Import"
									className={itemClass}
									isActive={pathname === "/import"}
									render={<Link to="/import" onClick={closeOnMobile} />}
								>
									<BoxSticker />
									<span>Import</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="Daily dig"
									className={itemClass}
									isActive={pathname === "/dig"}
									render={<Link to="/dig" onClick={closeOnMobile} />}
								>
									<GemSticker />
									<span>Daily dig</span>
								</SidebarMenuButton>
								{waiting > 0 && (
									<SidebarMenuBadge className="top-2.5! right-2 rotate-6 rounded-full bg-poster-coral font-extrabold text-white! peer-data-active/menu-button:text-white">
										{waiting}
									</SidebarMenuBadge>
								)}
							</SidebarMenuItem>
							<SidebarMenuItem>
								<SidebarMenuButton
									tooltip="Let go"
									className={itemClass}
									isActive={pathname === "/let-go"}
									render={<Link to="/let-go" onClick={closeOnMobile} />}
								>
									<BalloonSticker />
									<span>Let go</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
						</SidebarMenu>
					</SidebarGroupContent>
				</SidebarGroup>

				{/* Quick-jump list of collections. Hidden in icon-rail mode so the
				    collapsed rail stays compact and scannable. */}
				<SidebarGroup className="group-data-[collapsible=icon]:hidden">
					<SidebarGroupLabel className={labelClass}>
						Collections
					</SidebarGroupLabel>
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
									return (
										<SidebarMenuItem key={collection.id}>
											<SidebarMenuButton
												isActive={isActive}
												className={itemClass}
												render={
													<Link
														to="/collections/$id"
														params={{ id: String(collection.id) }}
														onClick={closeOnMobile}
													/>
												}
											>
												<FolderSticker
													color={collection.color}
													tone={collection.id}
												/>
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
					{user.role === "owner" && (
						<SidebarMenuItem>
							<SidebarMenuButton
								tooltip="Admin"
								className={itemClass}
								isActive={pathname === "/admin"}
								render={<Link to="/admin" onClick={closeOnMobile} />}
							>
								<StarSticker />
								<span>Admin</span>
							</SidebarMenuButton>
						</SidebarMenuItem>
					)}
					<SidebarMenuItem>
						<SidebarMenuButton
							tooltip="Settings"
							className={itemClass}
							isActive={pathname === "/settings"}
							render={<Link to="/settings" onClick={closeOnMobile} />}
						>
							<GearSticker />
							<span>Settings</span>
						</SidebarMenuButton>
					</SidebarMenuItem>
					<SidebarMenuItem>
						<SidebarMenuButton
							size="lg"
							tooltip={user.name || user.email}
							className="rounded-full px-2 group-data-[collapsible=icon]:justify-center [&_svg]:size-8"
							render={<Link to="/settings" onClick={closeOnMobile} />}
						>
							<FaceSticker />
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
