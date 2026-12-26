import { useUser } from "@clerk/expo";
import { useAtomValue } from "@effect/atom-react";
import { T, part, plural, useGT } from "gt-react-native";
import { memo } from "react";
import { Pressable, View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { connectedEnvironmentIdsAtom } from "../../state/presentation";
import { hasCloudPublicConfig } from "../cloud/publicConfig";
import { ConnectionStatusDot } from "../connection/ConnectionStatusDot";
import { useSelectWorkspaceTab } from "../layout/workspace/useSelectWorkspaceTab";

/** Ends the thread list with whose workspace it is. Opens Settings. */
export const ThreadListProfileRow = memo(function ThreadListProfileRow(props: {
  readonly pane: "screen" | "sidebar";
}) {
  const gt = useGT();
  const selectTab = useSelectWorkspaceTab();
  const connected = useAtomValue(connectedEnvironmentIdsAtom, (ids) => ids.length);
  const sidebarPane = props.pane === "sidebar";
  const muted = sidebarPane ? "text-drawer-foreground-muted" : "text-foreground-muted";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={gt`Opens settings`}
      onPress={() => selectTab("settings")}
      className={cn(
        "min-h-14 flex-row items-center gap-3 py-2 active:opacity-60",
        sidebarPane ? "px-3" : "px-5",
      )}
    >
      <View className="size-9 items-center justify-center rounded-full bg-subtle-strong">
        <SymbolView
          name="person.crop.circle"
          size={20}
          tintColorClassName="accent-icon"
          type="monochrome"
        />
      </View>
      <View className="min-w-0 flex-1">
        <Text
          numberOfLines={1}
          className={cn(
            "text-base font-t3-medium",
            sidebarPane ? "text-drawer-foreground" : "text-foreground",
          )}
        >
          {hasCloudPublicConfig() ? <SignedInName /> : <T>Profile</T>}
        </Text>
        <View className="flex-row items-center">
          <View className="-ml-1">
            <ConnectionStatusDot
              state={connected > 0 ? "connected" : "available"}
              pulse={false}
              size={6}
            />
          </View>
          <Text numberOfLines={1} className={cn("shrink text-xs", muted)}>
            {gt`${plural(
              { count: connected },
              {
                one: part`${{ count: connected }} connected`,
                other: part`${{ count: connected }} connected`,
              },
            )}`}
          </Text>
        </View>
      </View>
      <SymbolView
        name="gearshape"
        size={18}
        tintColorClassName={sidebarPane ? "accent-drawer-foreground-muted" : "accent-icon-muted"}
        type="monochrome"
      />
    </Pressable>
  );
});

function SignedInName() {
  const { user } = useUser();
  return user?.fullName || user?.username || <T>Profile</T>;
}
