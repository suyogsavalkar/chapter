import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import type {
  CreateFirstAssistantInput,
  CreateFirstAssistantResult,
  FirstAssistantFailure,
} from "@t3tools/client-runtime/first-assistant";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { useMessages } from "gt-react";

import { readCanCreateAssistant, readNewAssistantDefaults } from "../lib/newAssistant";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { readProjects, readThreadShell } from "../state/entities";
import { environmentSummaries } from "../state/presentation";
import { environmentServerConfigsAtom } from "../state/server";
import { readEnvironmentScope } from "../state/session";
import { threadEnvironment } from "../state/threads";
import { useOrchestrationCommand } from "../state/use-orchestration-command";

const failed = (
  reason: FirstAssistantFailure,
  detail: string | null = null,
): CreateFirstAssistantResult => ({ kind: "failed", reason, detail });

/**
 * The only place first-run setup creates an assistant. The server still needs a project for one,
 * so this borrows the computer's first usable project; a call that needs none replaces the lookup.
 * Passing the same `threadId` again never creates a second assistant.
 */
export function useCreateFirstAssistant() {
  const messages = useMessages();
  const createAssistant = useOrchestrationCommand(threadEnvironment.createAssistant, {
    reportFailure: false,
  });
  return async ({
    environmentId,
    threadId,
    name,
  }: CreateFirstAssistantInput): Promise<CreateFirstAssistantResult> => {
    const threadRef = scopeThreadRef(environmentId, threadId);
    // An earlier attempt can have reached the server without its reply reaching this client.
    const exists = () => readThreadShell(threadRef) !== null;
    if (exists()) return { kind: "created", threadRef };
    if (
      !appAtomRegistry.get(environmentSummaries.connectedEnvironmentIdsAtom).includes(environmentId)
    ) {
      return failed("disconnected");
    }
    if (!readEnvironmentScope(environmentId, AuthOrchestrationOperateScope)) {
      return failed("notAllowed");
    }
    const config = appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId);
    if (config?.environment.capabilities.assistantThreads !== true) return failed("unsupported");

    const projects = readProjects()
      .filter((project) => project.environmentId === environmentId)
      .map((project) => scopeProjectRef(environmentId, project.id))
      .filter(readCanCreateAssistant);
    if (projects.length === 0) return failed("noProject");
    const [target] = projects.flatMap((projectRef) => {
      const defaults = readNewAssistantDefaults(projectRef);
      return defaults === null ? [] : [{ projectId: projectRef.projectId, ...defaults }];
    });
    if (target === undefined) return failed("noSubscription");

    const result = await createAssistant({
      environmentId,
      input: { threadId, title: name.trim(), creationSource: "web", ...target },
    });
    if (result._tag === "Success" || exists()) return { kind: "created", threadRef };
    return failed(
      "failed",
      isAtomCommandInterrupted(result)
        ? null
        : thrownErrorMessage(squashAtomCommandFailure(result), messages),
    );
  };
}
