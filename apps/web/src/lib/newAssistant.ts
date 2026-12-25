import { isScratchProject } from "@t3tools/client-runtime/state/projects";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveNewThreadModelSelection } from "@t3tools/shared/usageLimits";

import { resolveProjectDefaultProviderModelSelection } from "../providerInstances";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { readProject } from "../state/entities";
import { environmentSummaries } from "../state/presentation";
import { environmentServerConfigsAtom } from "../state/server";
import { readEnvironmentScope } from "../state/session";
import { DEFAULT_INTERACTION_MODE } from "../types";

/** Where a new assistant works: a project's root, or without one a folder made for it. */
export interface NewAssistantTarget {
  readonly environmentId: EnvironmentId;
  readonly projectId?: ProjectId;
}

/** `project` is null when the assistant gets its own folder, as it does from No project. */
function readAssistantWorkspace({ environmentId, projectId }: NewAssistantTarget) {
  const config = appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId);
  if (config?.environment.capabilities.assistantThreads !== true) return null;
  if (projectId !== undefined) {
    const project = readProject({ environmentId, projectId });
    if (project === null) return null;
    if (!isScratchProject(project, config.scratchWorkspaceRoot)) return { config, project };
  }
  return config.environment.capabilities.assistantWorkspaces === true
    ? { config, project: null }
    : null;
}

export function readCanCreateAssistant(target: NewAssistantTarget): boolean {
  const { environmentId } = target;
  const workspace = readAssistantWorkspace(target);
  return (
    workspace !== null &&
    workspace.project?.archivedAt == null &&
    appAtomRegistry.get(environmentSummaries.connectedEnvironmentIdsAtom).includes(environmentId) &&
    readEnvironmentScope(environmentId, AuthOrchestrationOperateScope)
  );
}

/**
 * The project and its defaults, or the environment's without one. An assistant outlives the thread
 * the user has open, so it takes nothing from that thread or from the last used composer settings.
 * Null when no provider can run.
 */
export function readNewAssistantDefaults(target: NewAssistantTarget) {
  const workspace = readAssistantWorkspace(target);
  if (workspace === null) return null;
  const { config, project } = workspace;
  const projectId = project?.id ?? null;
  const { settings } = resolveProjectSettings(config.settings, projectId, project);
  const { selection } = resolveNewThreadModelSelection({
    defaultSelection:
      settings.defaultModelSelection ??
      resolveProjectDefaultProviderModelSelection(config.providers, config.settings, projectId),
    fallbackSelection: config.settings.fallbackModelSelection ?? null,
    providers: config.providers,
    settings: config.settings,
    projectId,
    now: Date.now(),
  });
  if (selection === null) return null;
  return {
    ...(project && { projectId: project.id }),
    modelSelection: selection,
    runtimeMode: settings.defaultRuntimeMode,
    interactionMode: DEFAULT_INTERACTION_MODE,
  };
}
