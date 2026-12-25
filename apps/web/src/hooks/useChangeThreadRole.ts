import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import * as ThreadUndo from "@t3tools/client-runtime/state/thread-undo";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { OrchestrationV2ThreadRole } from "@t3tools/contracts/orchestrationV2";
import { msg, useMessages } from "gt-react";

import { closeHiddenCodingViews } from "../assistantCodingToolsStore";
import { stackedThreadToast, toastManager } from "../components/ui/toast";
import { threadEnvironment } from "../state/threads";
import { useOrchestrationCommand } from "../state/use-orchestration-command";

/** Turns a thread into an assistant or back, and reports a failure. */
export function useChangeThreadRole() {
  const m = useMessages();
  const updateThreadMetadata = useOrchestrationCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  return async (target: ScopedThreadRef, threadRole: OrchestrationV2ThreadRole) => {
    const result = await updateThreadMetadata({
      environmentId: target.environmentId,
      input: { threadId: target.threadId, threadRole },
    });
    if (result._tag === "Success") {
      // Either Undo can put back an earlier snooze, which an assistant does not take.
      if (threadRole === "assistant") {
        closeHiddenCodingViews(target);
        ThreadUndo.invalidate("settle", scopedThreadKey(target));
        ThreadUndo.invalidate("snooze", scopedThreadKey(target));
      }
      return;
    }
    if (isAtomCommandInterrupted(result)) return;
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title:
          threadRole === "assistant"
            ? m(msg("Failed to convert to assistant"))
            : m(msg("Failed to convert to regular thread")),
        description:
          thrownErrorMessage(squashAtomCommandFailure(result), m) ?? m(msg("An error occurred.")),
      }),
    );
  };
}
