import {
  newAssistantEnvironments,
  type NewAssistantFilter,
} from "@t3tools/client-runtime/state/new-assistant-target";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react";
import { PlusIcon } from "lucide-react";

import { useAssistantEnvironments } from "../../hooks/useAssistantEnvironments";
import { NewAssistantMenu } from "../NewAssistantMenu";
import { MenuTrigger } from "../ui/menu";
import { SidebarHeaderIconButton } from "./SidebarThreadHeader";

export function SidebarNewAssistantButton(props: {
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
  const label = gt`New assistant`;
  return environments.length > 1 ? (
    <NewAssistantMenu
      align="end"
      environments={environments}
      onChoose={(environment) => props.onNewAssistant([environment])}
      trigger={
        <MenuTrigger render={<SidebarHeaderIconButton label={label} />}>
          <PlusIcon />
        </MenuTrigger>
      }
    />
  ) : (
    <SidebarHeaderIconButton label={label} onClick={() => props.onNewAssistant(environments)}>
      <PlusIcon />
    </SidebarHeaderIconButton>
  );
}
