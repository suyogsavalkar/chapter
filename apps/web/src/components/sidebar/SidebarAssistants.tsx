import type { AssistantListState } from "@t3tools/client-runtime/state/assistant-list";
import { T, useGT } from "gt-react";

import { CollapsibleSectionHeader } from "../ui/collapsible-section-header";

/** Stands in for the assistants' rows while the sidebar lists none. */
export function SidebarAssistantsHint(props: {
  readonly state: Exclude<AssistantListState, "listed">;
}) {
  return (
    <li
      data-thread-selection-safe
      className="mx-0.5 list-none px-2 pt-1 pb-3 text-xs text-sidebar-muted-foreground"
    >
      {props.state === "filtered" ? (
        <T>Your assistants are hidden by the current filter.</T>
      ) : (
        <T>
          Give an assistant a name and a job. It stays here, so you can pick up where you left off.
        </T>
      )}
    </li>
  );
}

/** Names the ordinary threads, which would otherwise read as more assistants. */
export function SidebarThreadsLabel() {
  const gt = useGT();
  return (
    <li data-thread-selection-safe className="mx-0.5 mt-2 list-none">
      <CollapsibleSectionHeader heading>
        {gt({ context: "sidebar section" })`Threads`}
      </CollapsibleSectionHeader>
    </li>
  );
}
