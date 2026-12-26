import type { AssistantListState } from "@t3tools/client-runtime/state/assistant-list";
import { T } from "gt-react-native";
import { memo } from "react";

import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";

/** Says why the list starts without assistants. */
export const ThreadListAssistantsHint = memo(function ThreadListAssistantsHint(props: {
  readonly state: AssistantListState;
  readonly pane: "screen" | "sidebar";
}) {
  const sidebarPane = props.pane === "sidebar";
  return (
    <Text
      className={cn(
        "pb-3 pt-1 text-sm",
        sidebarPane ? "px-3 text-drawer-foreground-muted" : "px-5 text-foreground-muted",
      )}
    >
      {props.state === "filtered" ? (
        <T>Your assistants are hidden by the current filter.</T>
      ) : (
        <T>
          Tap + to add an assistant. Give it a name and a job, and it stays here so you can pick up
          where you left off.
        </T>
      )}
    </Text>
  );
});
