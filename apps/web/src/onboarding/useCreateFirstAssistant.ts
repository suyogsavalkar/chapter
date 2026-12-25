import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  createFirstAssistant,
  type CreateFirstAssistantInput,
} from "@t3tools/client-runtime/first-assistant";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { useMessages } from "gt-react";

import { appAtomRegistry } from "../rpc/atomRegistry";
import { readThreadShell } from "../state/entities";
import { environmentSummaries } from "../state/presentation";
import { environmentServerConfigsAtom } from "../state/server";
import { readEnvironmentScope } from "../state/session";
import { threadEnvironment } from "../state/threads";
import { useOrchestrationCommand } from "../state/use-orchestration-command";

/** `createFirstAssistant` with this app's connection, permissions and commands. */
export function useCreateFirstAssistant() {
  const messages = useMessages();
  const submit = useOrchestrationCommand(threadEnvironment.createAssistant, {
    reportFailure: false,
  });
  return (input: CreateFirstAssistantInput) =>
    createFirstAssistant(input, {
      creationSource: "web",
      now: Date.now,
      threadExists: (threadRef) => readThreadShell(threadRef) !== null,
      isConnected: (environmentId) =>
        appAtomRegistry
          .get(environmentSummaries.connectedEnvironmentIdsAtom)
          .includes(environmentId),
      canOperate: (environmentId) =>
        readEnvironmentScope(environmentId, AuthOrchestrationOperateScope),
      readConfig: (environmentId) =>
        appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId),
      submit,
      errorText: (error) => thrownErrorMessage(error, messages),
    });
}
