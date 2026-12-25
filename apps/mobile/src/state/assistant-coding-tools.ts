import { useAtomValue } from "@effect/atom-react";
import {
  NO_ASSISTANT_CODING_TOOLS,
  showsCodingTools,
  withAssistantCodingTools,
} from "@t3tools/client-runtime/state/assistant-coding-tools";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { scopedThreadKey } from "../lib/scopedEntities";
import type { Preferences } from "../persistence/mobile-preferences";
import { appAtomRegistry } from "./atom-registry";
import { mobilePreferencesAtom, saveMobilePreferences } from "./preferences";
import { useAtomCommand } from "./use-atom-command";

type CodingToolsThread = Pick<EnvironmentThreadShell, "environmentId" | "id" | "threadRole">;

const selectEnabled = (preferences: AsyncResult.AsyncResult<Preferences, unknown>) =>
  AsyncResult.isSuccess(preferences) ? preferences.value.assistantCodingTools : undefined;

export function threadShowsCodingTools(
  thread: CodingToolsThread | null | undefined,
  preferences: Pick<Preferences, "assistantCodingTools">,
): boolean {
  return showsCodingTools(
    thread,
    thread ? scopedThreadKey(thread.environmentId, thread.id) : null,
    preferences.assistantCodingTools ?? NO_ASSISTANT_CODING_TOOLS,
  );
}

export function showCodingToolsUpdate(thread: CodingToolsThread, show: boolean) {
  const key = scopedThreadKey(thread.environmentId, thread.id);
  return {
    transform: (current: Preferences): Partial<Preferences> => ({
      assistantCodingTools: withAssistantCodingTools(
        current.assistantCodingTools ?? NO_ASSISTANT_CODING_TOOLS,
        key,
        show,
      ),
    }),
  };
}

export function useShowCodingTools(thread: CodingToolsThread | null | undefined): boolean {
  const assistantCodingTools = useAtomValue(mobilePreferencesAtom, selectEnabled);
  return threadShowsCodingTools(thread, assistantCodingTools ? { assistantCodingTools } : {});
}

/** For handlers shared by many threads, such as a list row's badge. */
export function readShowCodingTools(thread: CodingToolsThread): boolean {
  const assistantCodingTools = selectEnabled(appAtomRegistry.get(mobilePreferencesAtom));
  return threadShowsCodingTools(thread, assistantCodingTools ? { assistantCodingTools } : {});
}

export function useSetShowCodingTools() {
  const save = useAtomCommand(saveMobilePreferences);
  return (thread: CodingToolsThread, show: boolean) =>
    void save(showCodingToolsUpdate(thread, show));
}
