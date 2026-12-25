import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import type {
  CreateFirstAssistantInput,
  CreateFirstAssistantResult,
  FirstAssistantFailure,
} from "@t3tools/client-runtime/first-assistant";
import { isScratchProject } from "@t3tools/client-runtime/state/projects";
import {
  isAtomCommandInterrupted,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { DEFAULT_PROVIDER_INTERACTION_MODE } from "@t3tools/contracts/providerPolicy";
import type { ServerConfig } from "@t3tools/contracts/server";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveNewThreadModelSelection } from "@t3tools/shared/usageLimits";
import { getMessages } from "gt-react-native";

import {
  buildModelOptions,
  resolveDefaultableModelSelection,
  resolveNewTaskModelSelection,
  serverConfigForCwd,
} from "../../lib/modelOptions";
import { appAtomRegistry } from "../../state/atom-registry";
import { connectedEnvironmentIdsAtom } from "../../state/presentation";
import { environmentProjects } from "../../state/projects";
import { environmentServerConfigsAtom } from "../../state/server";
import { readEnvironmentScope } from "../../state/session";
import { environmentThreadShells, threadEnvironment } from "../../state/threads";

const failed = (
  reason: FirstAssistantFailure,
  detail: string | null = null,
): CreateFirstAssistantResult => ({ kind: "failed", reason, detail });

// The rule `assistantThreads.ts` keeps private; both go once creating needs no project.
function projectDefaults(environmentConfig: ServerConfig, project: EnvironmentProject) {
  const config = serverConfigForCwd(environmentConfig, project.workspaceRoot || null);
  const { settings } = resolveProjectSettings(config.settings, project.id, project);
  const projectDefault = resolveDefaultableModelSelection(
    config,
    settings.defaultModelSelection,
    project.id,
  );
  const { selection } = resolveNewThreadModelSelection({
    defaultSelection: resolveNewTaskModelSelection({
      draftSelection: null,
      projectDefaultSelection: projectDefault,
      stickySelection: null,
      modelOptions: buildModelOptions(config, projectDefault, undefined, project.id),
    }),
    fallbackSelection: config.settings.fallbackModelSelection,
    providers: config.providers,
    settings: config.settings,
    projectId: project.id,
    now: Date.now(),
  });
  return selection && { modelSelection: selection, runtimeMode: settings.defaultRuntimeMode };
}

/**
 * The only place first-run setup creates an assistant. The server still needs a project for one,
 * so this borrows the computer's first usable project; a call that needs none replaces the lookup.
 * Passing the same `threadId` again never creates a second assistant.
 */
export async function createFirstAssistant({
  environmentId,
  threadId,
  name,
}: CreateFirstAssistantInput): Promise<CreateFirstAssistantResult> {
  const threadRef = scopeThreadRef(environmentId, threadId);
  // An earlier attempt can have reached the server without its reply reaching this phone.
  const exists = () =>
    appAtomRegistry.get(environmentThreadShells.threadShellAtom(threadRef)) !== null;
  if (exists()) return { kind: "created", threadRef };
  if (!appAtomRegistry.get(connectedEnvironmentIdsAtom).includes(environmentId)) {
    return failed("disconnected");
  }
  if (!readEnvironmentScope(environmentId, AuthOrchestrationOperateScope)) {
    return failed("notAllowed");
  }
  const config = appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId);
  if (config?.environment.capabilities.assistantThreads !== true) return failed("unsupported");

  const projects = appAtomRegistry
    .get(environmentProjects.projectsAtom)
    .filter(
      (project) =>
        project.environmentId === environmentId &&
        project.archivedAt == null &&
        !isScratchProject(project, config.scratchWorkspaceRoot),
    );
  if (projects.length === 0) return failed("noProject");
  const [target] = projects.flatMap((project) => {
    const defaults = projectDefaults(config, project);
    return defaults ? [{ projectId: project.id, ...defaults }] : [];
  });
  if (target === undefined) return failed("noSubscription");

  const result = await runAtomCommand(
    appAtomRegistry,
    threadEnvironment.createAssistant,
    {
      environmentId,
      input: {
        threadId,
        title: name.trim(),
        creationSource: "mobile",
        ...target,
        interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
      },
    },
    { reportFailure: false },
  );
  if (result._tag === "Success" || exists()) return { kind: "created", threadRef };
  return failed(
    "failed",
    isAtomCommandInterrupted(result)
      ? null
      : errorDisplayMessage(squashAtomCommandFailure(result), await getMessages()),
  );
}
