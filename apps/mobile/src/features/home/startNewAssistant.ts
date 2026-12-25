import {
  newAssistantProblemCopy,
  resolveNewAssistantTarget,
} from "@t3tools/client-runtime/state/new-assistant-target";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import { getMessages } from "gt-react-native";

import * as Dialog from "../../components/ui/Dialog";
import { appAtomRegistry } from "../../state/atom-registry";
import { readNewThreadProject } from "../../state/new-thread-project";
import { connectedEnvironmentIdsAtom } from "../../state/presentation";
import { environmentProjects } from "../../state/projects";
import { environmentServerConfigsAtom } from "../../state/server";
import { readEnvironmentScope } from "../../state/session";
import type { WorkspaceDetail } from "../layout/workspace/workspace-detail-selection";
import {
  chooseNewAssistant,
  promptNewAssistant,
  type useAssistantEnvironments,
} from "../threads/assistantThreads";

/** The thread list's one way to start an assistant. */
export async function startNewAssistant(input: {
  /** The machines that can start one without a project, the current one first. */
  readonly environments: ReturnType<typeof useAssistantEnvironments>;
  /** What the list is filtered to. */
  readonly environmentId: EnvironmentId | null;
  readonly projectRefs: readonly ScopedProjectRef[] | null;
  readonly preferred: readonly (ScopedProjectRef | null | undefined)[];
  readonly addProject: () => void;
  readonly openThread: (detail: WorkspaceDetail) => void;
}): Promise<void> {
  const configs = appAtomRegistry.get(environmentServerConfigsAtom);
  const connectedIds = appAtomRegistry.get(connectedEnvironmentIdsAtom);
  const { environmentId: filterEnvironmentId, projectRefs } = input;
  const target = resolveNewAssistantTarget({
    environments: input.environments,
    projects: appAtomRegistry.get(environmentProjects.projectsAtom),
    filter: {
      environment:
        filterEnvironmentId === null
          ? null
          : (environmentId) => environmentId === filterEnvironmentId,
      project:
        projectRefs === null
          ? null
          : (project) =>
              projectRefs.some(
                (ref) =>
                  ref.environmentId === project.environmentId && ref.projectId === project.id,
              ),
    },
    preferred: input.preferred,
    redirect: readNewThreadProject,
    canCreate: ({ environmentId, isScratch }) =>
      configs.get(environmentId)?.environment.capabilities[
        isScratch ? "assistantWorkspaces" : "assistantThreads"
      ] === true &&
      connectedIds.includes(environmentId) &&
      readEnvironmentScope(environmentId, AuthOrchestrationOperateScope),
  });
  switch (target.kind) {
    case "environments":
      return chooseNewAssistant(target.environments, input.openThread);
    case "project":
      return promptNewAssistant(target.project, input.openThread);
    case "needs-project":
      input.addProject();
      return;
    default: {
      const { title, description } = newAssistantProblemCopy(target.kind, await getMessages());
      Dialog.alert(title, description);
    }
  }
}
