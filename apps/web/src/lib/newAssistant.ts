import { isScratchProject } from "@t3tools/client-runtime/state/projects";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveNewThreadModelSelection } from "@t3tools/shared/usageLimits";

import { resolveProjectDefaultProviderModelSelection } from "../providerInstances";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { readProject } from "../state/entities";
import { environmentSummaries } from "../state/presentation";
import { environmentServerConfigsAtom } from "../state/server";
import { readEnvironmentScope } from "../state/session";
import { DEFAULT_INTERACTION_MODE } from "../types";

/** An assistant works in its project's root, which the shared No project folder does not offer. */
export function readCanCreateAssistant(projectRef: ScopedProjectRef): boolean {
  const { environmentId } = projectRef;
  const project = readProject(projectRef);
  const config = appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId);
  return (
    project !== null &&
    project.archivedAt == null &&
    config?.environment.capabilities.assistantThreads === true &&
    !isScratchProject(project, config.scratchWorkspaceRoot) &&
    appAtomRegistry.get(environmentSummaries.connectedEnvironmentIdsAtom).includes(environmentId) &&
    readEnvironmentScope(environmentId, AuthOrchestrationOperateScope)
  );
}

/**
 * The project's own defaults. An assistant outlives the thread the user has open, so it takes
 * nothing from that thread or from the last used composer settings. Null when no provider can run.
 */
export function readNewAssistantDefaults(projectRef: ScopedProjectRef) {
  const project = readProject(projectRef);
  const config = appAtomRegistry.get(environmentServerConfigsAtom).get(projectRef.environmentId);
  if (project === null || config?.environment.capabilities.assistantThreads !== true) return null;
  const { settings } = resolveProjectSettings(config.settings, project.id, project);
  const { selection } = resolveNewThreadModelSelection({
    defaultSelection:
      settings.defaultModelSelection ??
      resolveProjectDefaultProviderModelSelection(config.providers, config.settings, project.id),
    fallbackSelection: config.settings.fallbackModelSelection ?? null,
    providers: config.providers,
    settings: config.settings,
    projectId: project.id,
    now: Date.now(),
  });
  if (selection === null) return null;
  return {
    modelSelection: selection,
    runtimeMode: settings.defaultRuntimeMode,
    interactionMode: DEFAULT_INTERACTION_MODE,
  };
}
