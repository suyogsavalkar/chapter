import { listAssistantEnvironments } from "@t3tools/client-runtime/state/assistant-environments";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";

import { appAtomRegistry } from "../../../state/atom-registry";
import { environmentPresentations } from "../../../state/presentation";
import { readEnvironmentScope } from "../../../state/session";
import type { WorkspaceEnvironment } from "../../../state/workspaceModel";

/** `useAssistantEnvironments` for a press, so the workspace does not re-render to stay ready. */
export function readAssistantEnvironments(
  onScreen: EnvironmentId | null,
  environments: ReadonlyArray<WorkspaceEnvironment>,
) {
  const configs = appAtomRegistry.get(environmentPresentations.serverConfigsAtom);
  return listAssistantEnvironments({
    current: onScreen,
    environments,
    canCreate: ({ environmentId, connectionState }) =>
      connectionState === "connected" &&
      readEnvironmentScope(environmentId, AuthOrchestrationOperateScope) &&
      configs.get(environmentId)?.environment.capabilities.assistantWorkspaces === true,
  }).map(({ environment: { environmentId, environmentLabel }, named }) => ({
    environmentId,
    label: environmentLabel,
    named,
  }));
}
