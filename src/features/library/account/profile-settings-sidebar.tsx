import {
  BuildingsIcon,
  CaretDownIcon,
  CheckIcon,
  ReceiptIcon,
  SlidersHorizontalIcon,
  UserIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "skytrack-ui/sidebar";
import { Separator } from "skytrack-ui/separator";
import { Menu, MenuItem, MenuPortal, MenuPopup, MenuPositioner, MenuTrigger } from "skytrack-ui/menu";
import { WORKSPACES, type WorkspaceDefinition } from "@/features/library/workspace/workspace-data.ts";
import type { SettingsPage } from "@/features/library/router";

type SettingsNavItem = {
  id: string;
  label: string;
  icon: typeof UserIcon;
  page?: SettingsPage;
};

function SettingsNavItemRow({
  item,
  activePage,
  onNavigate,
}: {
  item: SettingsNavItem;
  activePage: SettingsPage;
  onNavigate: (page: SettingsPage) => void;
}) {
  const Icon = item.icon;
  const page = item.page;
  const isActive = item.page === activePage;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        size="default"
        isActive={isActive}
        tooltip={item.label}
        data-testid={`ms-profile-nav-${item.id}`}
        onClick={page ? () => onNavigate(page) : undefined}
      >
        <Icon aria-hidden="true" weight={isActive ? "fill" : "regular"} />
        <span>{item.label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export default function ProfileSettingsSidebar({
  activeWorkspace,
  onSelectWorkspace,
  activePage,
  onNavigate,
}: {
  activeWorkspace: WorkspaceDefinition;
  onSelectWorkspace: (id: string) => void;
  activePage: SettingsPage;
  onNavigate: (page: SettingsPage) => void;
}) {
  const accountItems: SettingsNavItem[] = [
    { id: "profile", label: "Profile", icon: UserIcon, page: "profile" },
    { id: "preferences", label: "Preferences", icon: SlidersHorizontalIcon, page: "preferences" },
    { id: "workspaces", label: "Workspaces", icon: BuildingsIcon, page: "workspaces" },
  ];
  const workspaceItems: SettingsNavItem[] = [
    { id: "members", label: "Members", icon: UsersThreeIcon, page: "members" },
    { id: "billing", label: "Usage & Billing", icon: ReceiptIcon },
  ];
  const canSwitchWorkspace = WORKSPACES.some((workspace) => workspace.role === "Admin");

  return (
    <Sidebar collapsible="none" aria-label="Settings navigation" data-testid="ms-profile-sidebar" className="bg-card">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Account</SidebarGroupLabel>
          <SidebarMenu>
            {accountItems.map((item) => (
              <SettingsNavItemRow key={item.id} item={item} activePage={activePage} onNavigate={onNavigate} />
            ))}
          </SidebarMenu>
        </SidebarGroup>
        <Separator />
        <SidebarGroup>
          {canSwitchWorkspace ? (
            <Menu>
              <SidebarGroupLabel
                render={<MenuTrigger data-testid="ms-profile-workspace-trigger" />}
                className="justify-start gap-2"
                aria-label={`${activeWorkspace.name} workspace switcher`}
              >
                <span className="truncate">{activeWorkspace.name}</span>
                <CaretDownIcon aria-hidden="true" />
              </SidebarGroupLabel>
              <MenuPortal>
                <MenuPositioner side="bottom" align="start" sideOffset={4}>
                  <MenuPopup className="w-60" data-testid="ms-profile-workspace-menu">
                    {WORKSPACES.map((workspace) => {
                      const isActive = workspace.id === activeWorkspace.id;
                      return (
                        <MenuItem
                          key={workspace.id}
                          className={isActive ? "font-medium" : undefined}
                          onClick={() => onSelectWorkspace(workspace.id)}
                        >
                          <span>{workspace.name}</span>
                          {isActive ? <CheckIcon aria-hidden="true" className="ml-auto" /> : null}
                        </MenuItem>
                      );
                    })}
                  </MenuPopup>
                </MenuPositioner>
              </MenuPortal>
            </Menu>
          ) : (
            <SidebarGroupLabel className="justify-start gap-2">
              <span className="truncate">{activeWorkspace.name}</span>
            </SidebarGroupLabel>
          )}
          <SidebarMenu>
            {workspaceItems.map((item) => (
              <SettingsNavItemRow key={item.id} item={item} activePage={activePage} onNavigate={onNavigate} />
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
