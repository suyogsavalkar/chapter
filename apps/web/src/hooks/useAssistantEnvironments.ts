import { listAssistantEnvironments } from "@t3tools/client-runtime/state/assistant-environments";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";

import { useEnvironments, usePrimaryEnvironmentId } from "../state/environments";
import { useEnvironmentsWithScope } from "../state/session";

/** The connected machines where "New assistant" works without a project, best match first. */
export function useAssistantEnvironments(onScreen: EnvironmentId | null) {
  const { environments } = useEnvironments();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const operable = useEnvironmentsWithScope(environments, AuthOrchestrationOperateScope);
  const byId = new Map(
    environments
      .filter(({ connection }) => connection.phase === "connected")
      .map((environment) => [environment.environmentId, environment]),
  );
  return listAssistantEnvironments({
    preferred: onScreen ?? primaryEnvironmentId,
    connected: [...byId.keys()],
    canCreate: (id) =>
      operable.has(id) &&
      byId.get(id)?.serverConfig?.environment.capabilities.assistantWorkspaces === true,
  }).map((environmentId) => ({ environmentId, label: byId.get(environmentId)!.label }));
}
