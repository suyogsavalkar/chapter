import { resolveProvidersForCwd } from "@t3tools/client-runtime/providerSkills";
import { isScratchProject } from "@t3tools/client-runtime/state/projects";
import {
  type NewAssistantProvider,
  newAssistantProviders,
} from "@t3tools/client-runtime/state/new-assistant-form";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { isManagedDriverAllowed } from "@t3tools/contracts/managedPolicy";
import type { ServerConfig } from "@t3tools/contracts/server";
import type { ClientSettings } from "@t3tools/contracts/settings";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveNewThreadModelSelection } from "@t3tools/shared/usageLimits";

import { mergeEnvironmentSettings } from "../hooks/useSettings";
import { getAppModelOptionsForInstance } from "../modelSelection";
import {
  type ProviderInstanceEntry,
  providerInstanceEntriesFor,
  resolveProjectDefaultProviderModelSelection,
} from "../providerInstances";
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

const readConfig = ({ environmentId }: NewAssistantTarget) =>
  appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId);

/**
 * `project` is null when the assistant gets its own folder, as it does from No project. `config`
 * lists the models of the project's own provider config.
 */
function readAssistantWorkspace(target: NewAssistantTarget, config = readConfig(target)) {
  const { environmentId, projectId } = target;
  if (config?.environment.capabilities.assistantThreads !== true) return null;
  if (projectId !== undefined) {
    const project = readProject({ environmentId, projectId });
    if (project === null) return null;
    if (!isScratchProject(project, config.scratchWorkspaceRoot)) {
      const providers = resolveProvidersForCwd(config.providers, project.workspaceRoot);
      return { config: { ...config, providers }, project };
    }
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
 * `modelSelection` is null when no provider can run.
 */
export function readNewAssistantDefaults(target: NewAssistantTarget, config?: ServerConfig) {
  const workspace = readAssistantWorkspace(target, config);
  if (workspace === null) return null;
  const { project } = workspace;
  const projectId = project?.id ?? null;
  const { providers, settings: serverSettings } = workspace.config;
  const { settings } = resolveProjectSettings(serverSettings, projectId, project);
  const { selection } = resolveNewThreadModelSelection({
    defaultSelection:
      settings.defaultModelSelection ??
      resolveProjectDefaultProviderModelSelection(providers, serverSettings, projectId),
    fallbackSelection: serverSettings.fallbackModelSelection ?? null,
    providers,
    settings: serverSettings,
    projectId,
    now: Date.now(),
  });
  return {
    ...(project && { projectId: project.id }),
    modelSelection: selection,
    runtimeMode: settings.defaultRuntimeMode,
    interactionMode: DEFAULT_INTERACTION_MODE,
  };
}

export interface NewAssistantProviderEntry extends NewAssistantProvider {
  readonly entry: ProviderInstanceEntry;
}

/** The providers that can run an assistant there, each with the models its picker lists. */
export function listNewAssistantProviders(
  target: NewAssistantTarget,
  config: ServerConfig,
  clientSettings: ClientSettings,
): ReadonlyArray<NewAssistantProviderEntry> {
  const workspace = readAssistantWorkspace(target, config);
  if (workspace === null) return [];
  const settings = mergeEnvironmentSettings(config.settings, clientSettings);
  return newAssistantProviders(
    providerInstanceEntriesFor(
      workspace.config.providers,
      config.settings,
      workspace.project?.id ?? null,
    )
      .filter(
        (entry) => entry.enabled && isManagedDriverAllowed(config.managedPolicy, entry.driverKind),
      )
      .map((entry) => ({
        instanceId: entry.instanceId,
        label: entry.displayName,
        snapshot: entry.snapshot,
        models: getAppModelOptionsForInstance(settings, entry),
        entry,
      })),
  );
}
