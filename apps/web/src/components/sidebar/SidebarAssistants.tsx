import type { AssistantListState } from "@t3tools/client-runtime/state/assistant-list";
import {
  newAssistantEnvironments,
  type NewAssistantFilter,
} from "@t3tools/client-runtime/state/new-assistant-target";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { T, useGT } from "gt-react";
import { PlusIcon } from "lucide-react";

import { useAssistantEnvironments } from "../../hooks/useAssistantEnvironments";
import { NewAssistantMenu } from "../NewAssistantMenu";
import { CollapsibleSectionHeader } from "../ui/collapsible-section-header";
import { Button } from "../ui/button";

/** Heads the sidebar list. The assistants' own rows follow it. */
export function SidebarAssistantsHeader(props: {
  readonly state: AssistantListState;
  readonly filter: NewAssistantFilter<never>;
  readonly onScreenEnvironmentId: EnvironmentId | null;
  /** Gets the machines that need no project: the picked one, or as many as there are to use. */
  readonly onNewAssistant: (
    environments: readonly { readonly environmentId: EnvironmentId }[],
  ) => void;
}) {
  const gt = useGT();
  const environments = newAssistantEnvironments(
    useAssistantEnvironments(props.onScreenEnvironmentId),
    props.filter,
  );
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
          environments.length > 1 ? (
            <NewAssistantMenu
              environments={environments}
              size="xs"
              icon={<PlusIcon />}
              onChoose={(environment) => props.onNewAssistant([environment])}
            />
          ) : (
            <Button size="xs" variant="outline" onClick={() => props.onNewAssistant(environments)}>
              <PlusIcon />
              <T>New assistant</T>
            </Button>
          )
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
