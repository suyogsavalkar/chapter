import { useUser } from "@clerk/react";
import { useAtomValue } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import { T, part, plural, useGT } from "gt-react";
import { ChevronsUpDownIcon, SettingsIcon, UserRoundIcon } from "lucide-react";

import { hasCloudPublicConfig } from "../../cloud/publicConfig";
import { useConnectedEnvironmentIds } from "../../state/environments";
import { hasMcpFailuresAtom } from "../../state/presentation";
import { cn } from "../../lib/utils";
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { SidebarMenuButton, SidebarMenuItem } from "../ui/sidebar";

/** The sidebar's account row. What it opens stays short: everything else lives in Settings. */
export function SidebarProfileMenu({ onNavigate }: { readonly onNavigate: () => void }) {
  const gt = useGT();
  const navigate = useNavigate();
  const connected = useConnectedEnvironmentIds().length;
  const hasMcpFailures = useAtomValue(hasMcpFailuresAtom);
  const mcpWarning = hasMcpFailures ? (
    <span aria-hidden className="size-2 shrink-0 rounded-full bg-warning" />
  ) : null;
  return (
    <SidebarMenuItem className="min-w-0 flex-1">
      <Menu>
        <MenuTrigger render={<SidebarMenuButton size="lg" />}>
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
          >
            <UserRoundIcon className="size-4" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sidebar-foreground">
              {hasCloudPublicConfig() ? <SignedInName /> : <T>Profile</T>}
            </span>
            <span className="flex min-w-0 items-center gap-1.5 text-xs font-normal">
              <span
                aria-hidden
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  connected > 0 ? "bg-success" : "bg-muted-foreground/40",
                )}
              />
              <span className="truncate">
                {gt`${plural(
                  { count: connected },
                  {
                    one: part`${{ count: connected }} connected`,
                    other: part`${{ count: connected }} connected`,
                  },
                )}`}
              </span>
            </span>
          </span>
          {mcpWarning}
          <ChevronsUpDownIcon aria-hidden className="size-4" />
        </MenuTrigger>
        <MenuPopup side="top" align="start">
          <MenuGroup>
            <MenuGroupLabel>
              <T>Personal workspace</T>
            </MenuGroupLabel>
            <MenuItem
              onClick={() => {
                onNavigate();
                void navigate({ to: "/settings" });
              }}
            >
              <SettingsIcon />
              <T>Settings</T>
              {mcpWarning}
            </MenuItem>
          </MenuGroup>
        </MenuPopup>
      </Menu>
    </SidebarMenuItem>
  );
}

function SignedInName() {
  const { user } = useUser();
  return user?.fullName || user?.username || <T>Profile</T>;
}
