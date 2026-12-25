import type { AssistantListState } from "@t3tools/client-runtime/state/assistant-list";
import { T, useGT } from "gt-react";
import { PlusIcon } from "lucide-react";

import { CollapsibleSectionHeader } from "../ui/collapsible-section-header";
import { Button } from "../ui/button";

/** Heads the sidebar list. The assistants' own rows follow it. */
export function SidebarAssistantsHeader(props: {
  readonly state: AssistantListState;
  readonly onNewAssistant: () => void;
}) {
  const gt = useGT();
  return (
    <li
      data-thread-selection-safe
      data-testid="sidebar-assistants-header"
      className="mx-0.5 flex list-none flex-col"
    >
      <CollapsibleSectionHeader
        heading
        tone="emphasized"
        accessory={
          <Button size="xs" variant="outline" onClick={props.onNewAssistant}>
            <PlusIcon />
            <T>New assistant</T>
          </Button>
        }
      >
        {gt({ context: "sidebar section" })`Assistants`}
      </CollapsibleSectionHeader>
      {props.state === "listed" ? null : (
        <p className="px-2 pt-1 pb-3 text-xs text-sidebar-muted-foreground">
          {props.state === "filtered" ? (
            <T>Your assistants are hidden by the current filter.</T>
          ) : (
            <T>
              Give an assistant a name and a job. It stays here, so you can pick up where you left
              off.
            </T>
          )}
        </p>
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
