import { resolveNewAssistantTarget } from "@t3tools/client-runtime/state/new-assistant-target";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import { getMessages, msg } from "gt-react-native";

import * as Dialog from "../../components/ui/Dialog";
import { appAtomRegistry } from "../../state/atom-registry";
import { readNewThreadProject } from "../../state/new-thread-project";
import { connectedEnvironmentIdsAtom } from "../../state/presentation";
import { environmentProjects } from "../../state/projects";
import { environmentServerConfigsAtom } from "../../state/server";
import { readEnvironmentScope } from "../../state/session";
import type { WorkspaceDetail } from "../layout/workspace/workspace-detail-selection";
import { promptNewAssistant } from "../threads/assistantThreads";

/**
 * The thread list's one way to start an assistant. It picks the project the assistant works in;
 * once an assistant needs none, this becomes a plain call.
 */
export async function startNewAssistant(input: {
  readonly preferred: readonly (ScopedProjectRef | null | undefined)[];
  readonly addProject: () => void;
  readonly openThread: (detail: WorkspaceDetail) => void;
}): Promise<void> {
  const configs = appAtomRegistry.get(environmentServerConfigsAtom);
  const connectedIds = appAtomRegistry.get(connectedEnvironmentIdsAtom);
  const target = resolveNewAssistantTarget({
    projects: appAtomRegistry.get(environmentProjects.projectsAtom),
    preferred: input.preferred,
    canCreate: ({ environmentId }) =>
      configs.get(environmentId)?.environment.capabilities.assistantThreads === true &&
      connectedIds.includes(environmentId) &&
      readEnvironmentScope(environmentId, AuthOrchestrationOperateScope),
  });
  switch (target.kind) {
    case "project":
      return promptNewAssistant(readNewThreadProject(target.project), input.openThread);
    case "needs-project":
      input.addProject();
      return;
    case "unavailable": {
      const m = await getMessages();
      Dialog.alert(
        m(msg("Can't create an assistant right now")),
        m(msg("Chapter needs a connected computer that is up to date and lets you start work.")),
      );
    }
  }
}
