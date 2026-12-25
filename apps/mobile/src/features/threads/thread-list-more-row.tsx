import { useGT, useMessages } from "gt-react-native";
import { memo } from "react";
import { Pressable } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { Menu } from "../../components/ui/Menu";
import { cn } from "../../lib/cn";
import {
  DEVELOPER_DESTINATION_TITLES,
  useDeveloperDestinations,
} from "../layout/workspace/developer-destinations";
import { useSelectWorkspaceTab } from "../layout/workspace/useSelectWorkspaceTab";

/** Ends the thread list with the developer destinations, one press away. */
export const ThreadListMoreRow = memo(function ThreadListMoreRow(props: {
  readonly pane: "screen" | "sidebar";
}) {
  const gt = useGT();
  const m = useMessages();
  const selectTab = useSelectWorkspaceTab();
  const destinations = useDeveloperDestinations();
  if (destinations.length === 0) return null;
  const sidebarPane = props.pane === "sidebar";
  const label = gt({ context: "opens a menu of less common destinations" })`More`;
  return (
    <Menu
      accessibilityLabel={label}
      actions={destinations.map((tab) => ({
        id: tab,
        title: m(DEVELOPER_DESTINATION_TITLES[tab]),
      }))}
      onPressAction={({ nativeEvent }) => {
        const tab = destinations.find((candidate) => candidate === nativeEvent.event);
        if (tab) selectTab(tab);
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        className={cn(
          "min-h-11 flex-row items-center gap-2 active:opacity-60",
          sidebarPane ? "px-3" : "px-5",
        )}
      >
        <SymbolView
          name="ellipsis"
          size={14}
          tintColorClassName={
            sidebarPane ? "accent-drawer-foreground-muted" : "accent-foreground-muted"
          }
          type="monochrome"
        />
        <Text
          className={cn(
            "text-sm",
            sidebarPane ? "text-drawer-foreground-muted" : "text-foreground-muted",
          )}
        >
          {label}
        </Text>
      </Pressable>
    </Menu>
  );
});
