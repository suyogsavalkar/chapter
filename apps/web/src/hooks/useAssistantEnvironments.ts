import { listAssistantEnvironments } from "@t3tools/client-runtime/state/assistant-environments";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";

import { useEnvironments, usePrimaryEnvironmentId } from "../state/environments";
import { useEnvironmentsWithScope } from "../state/session";

/** The connected machines where "New assistant" works without a project, the current one first. */
export function useAssistantEnvironments(onScreen: EnvironmentId | null) {
  const { environments } = useEnvironments();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const operable = useEnvironmentsWithScope(environments, AuthOrchestrationOperateScope);
  return listAssistantEnvironments({
    current: onScreen ?? primaryEnvironmentId,
    environments,
    canCreate: ({ environmentId, connection, serverConfig }) =>
      connection.phase === "connected" &&
      operable.has(environmentId) &&
      serverConfig?.environment.capabilities.assistantWorkspaces === true,
  }).map(({ environment: { environmentId, label }, named }) => ({ environmentId, label, named }));
}
