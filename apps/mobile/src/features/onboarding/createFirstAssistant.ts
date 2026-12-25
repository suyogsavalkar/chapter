import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import {
  type CreateFirstAssistantInput,
  createFirstAssistant as createSharedFirstAssistant,
} from "@t3tools/client-runtime/first-assistant";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { getMessages } from "gt-react-native";

import { appAtomRegistry } from "../../state/atom-registry";
import { connectedEnvironmentIdsAtom } from "../../state/presentation";
import { environmentServerConfigsAtom } from "../../state/server";
import { readEnvironmentScope } from "../../state/session";
import { environmentThreadShells, threadEnvironment } from "../../state/threads";

/** The shared `createFirstAssistant` with this app's connection, permissions and commands. */
export const createFirstAssistant = (input: CreateFirstAssistantInput) =>
  createSharedFirstAssistant(input, {
    creationSource: "mobile",
    now: Date.now,
    threadExists: (threadRef) =>
      appAtomRegistry.get(environmentThreadShells.threadShellAtom(threadRef)) !== null,
    isConnected: (environmentId) =>
      appAtomRegistry.get(connectedEnvironmentIdsAtom).includes(environmentId),
    canOperate: (environmentId) =>
      readEnvironmentScope(environmentId, AuthOrchestrationOperateScope),
    readConfig: (environmentId) =>
      appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId),
    submit: (request) =>
      runAtomCommand(appAtomRegistry, threadEnvironment.createAssistant, request, {
        reportFailure: false,
      }),
    errorText: async (error) => errorDisplayMessage(error, await getMessages()),
  });
