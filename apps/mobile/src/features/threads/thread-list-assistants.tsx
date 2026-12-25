import type { AssistantListState } from "@t3tools/client-runtime/state/assistant-list";
import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import { useNavigation } from "@react-navigation/native";
import { T, useGT } from "gt-react-native";
import { memo } from "react";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/cn";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { appAtomRegistry } from "../../state/atom-registry";
import { steadyNavigationThreadShellsAtom } from "../../state/threads";
import { startNewAssistant } from "../home/startNewAssistant";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";

function openThreadProject(selectedThreadKey: string | null) {
  if (selectedThreadKey === null) return null;
  const thread = appAtomRegistry
    .get(steadyNavigationThreadShellsAtom)
    .find((shell) => scopedThreadKey(shell.environmentId, shell.id) === selectedThreadKey);
  return thread ? { environmentId: thread.environmentId, projectId: thread.projectId } : null;
}

/** Heads the thread list. The assistants' own rows follow it. */
export const ThreadListAssistantsHeader = memo(function ThreadListAssistantsHeader(props: {
  readonly state: AssistantListState;
  readonly pane: "screen" | "sidebar";
  /** The projects the list is filtered to, which a new assistant should work in. */
  readonly projectRefs: readonly ScopedProjectRef[] | null;
  readonly selectedThreadKey: string | null;
}) {
  const gt = useGT();
  const navigation = useNavigation();
  const selectDetail = useSelectWorkspaceDetail();
  const sidebarPane = props.pane === "sidebar";
  return (
    <View className={cn("pb-2 pt-1", sidebarPane ? "px-3" : "px-5")}>
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text
          accessibilityRole="header"
          className={cn(
            "text-base font-t3-bold",
            sidebarPane ? "text-drawer-foreground" : "text-foreground",
          )}
        >
          {gt({ context: "thread list section" })`Assistants`}
        </Text>
        <Button
          size="compact"
          icon="plus"
          label={gt`New assistant`}
          onPress={() =>
            void startNewAssistant({
              preferred: [...(props.projectRefs ?? []), openThreadProject(props.selectedThreadKey)],
              addProject: () => navigation.navigate("AddProject"),
              openThread: selectDetail,
            })
          }
        />
      </View>
      {props.state === "listed" ? null : (
        <Text
          className={cn(
            "pt-1 text-sm",
            sidebarPane ? "text-drawer-foreground-muted" : "text-foreground-muted",
          )}
        >
          {props.state === "filtered" ? (
            <T>Your assistants are hidden by the current filter.</T>
          ) : (
            <T>
              Hand ongoing work to an assistant. It remembers the goal and follows through, day
              after day.
            </T>
          )}
        </Text>
      )}
    </View>
  );
});
