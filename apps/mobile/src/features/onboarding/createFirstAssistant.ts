import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import type {
  CreateFirstAssistantInput,
  CreateFirstAssistantResult,
  FirstAssistantFailure,
} from "@t3tools/client-runtime/first-assistant";
import {
  isAtomCommandInterrupted,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { DEFAULT_PROVIDER_INTERACTION_MODE } from "@t3tools/contracts/providerPolicy";
import { getMessages } from "gt-react-native";

import { appAtomRegistry } from "../../state/atom-registry";
import { connectedEnvironmentIdsAtom } from "../../state/presentation";
import { environmentServerConfigsAtom } from "../../state/server";
import { readEnvironmentScope } from "../../state/session";
import { environmentThreadShells, threadEnvironment } from "../../state/threads";
import { readAssistantDefaults } from "../threads/assistantThreads";

const failed = (
  reason: FirstAssistantFailure,
  detail: string | null = null,
): CreateFirstAssistantResult => ({ kind: "failed", reason, detail });

/**
 * The only place first-run setup creates an assistant. It asks for no project, so the server gives
 * the assistant a folder of its own. Passing the same `threadId` again never creates a second one.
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
  if (config?.environment.capabilities.assistantWorkspaces !== true) return failed("unsupported");
  const defaults = readAssistantDefaults({ environmentId, project: null });
  if (!defaults) return failed("noSubscription");

  const result = await runAtomCommand(
    appAtomRegistry,
    threadEnvironment.createAssistant,
    {
      environmentId,
      input: {
        threadId,
        title: name.trim(),
        creationSource: "mobile",
        ...defaults,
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
