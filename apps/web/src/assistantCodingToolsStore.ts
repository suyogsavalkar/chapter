import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  NO_ASSISTANT_CODING_TOOLS,
  readAssistantCodingTools,
  showsCodingTools,
  withAssistantCodingTools,
  type AssistantCodingTools,
} from "@t3tools/client-runtime/state/assistant-coding-tools";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { createContext } from "react";
import { create } from "zustand";

import { subscribeLocalStorageKey } from "./hooks/useLocalStorage";
import { useRightPanelStore } from "./rightPanelStore";
import { readThreadShell, useQuietThreadShellSelector } from "./state/entities";
import { useTerminalUiStateStore } from "./terminalUiStateStore";

const STORAGE_KEY = "chapter:assistant-coding-tools:v1";

function readStored(): AssistantCodingTools {
  try {
    return readAssistantCodingTools(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null"));
  } catch {
    return NO_ASSISTANT_CODING_TOOLS;
  }
}

export const useAssistantCodingToolsStore = create<{ readonly enabled: AssistantCodingTools }>()(
  () => ({ enabled: readStored() }),
);

if (typeof window !== "undefined") {
  const unsubscribe = subscribeLocalStorageKey(STORAGE_KEY, () => {
    useAssistantCodingToolsStore.setState({ enabled: readStored() });
  });
  import.meta.hot?.dispose(unsubscribe);
}

/** The enclosing chat's answer. A side chat follows the thread whose panel it is in. */
export const ShowCodingToolsContext = createContext(true);

const selectThreadRole = (thread: ReturnType<typeof readThreadShell>) => thread?.threadRole;

export function useShowCodingTools(ref: ScopedThreadRef): boolean {
  const threadRole = useQuietThreadShellSelector(ref, selectThreadRole);
  return useAssistantCodingToolsStore((state) =>
    showsCodingTools({ threadRole }, scopedThreadKey(ref), state.enabled),
  );
}

export function readShowCodingTools(ref: ScopedThreadRef): boolean {
  return showsCodingTools(
    readThreadShell(ref),
    scopedThreadKey(ref),
    useAssistantCodingToolsStore.getState().enabled,
  );
}

/**
 * Leaves the diff, change request, terminal or device view an assistant with hidden coding tools
 * has open. Terminal and device sessions keep running.
 */
export function closeHiddenCodingViews(ref: ScopedThreadRef) {
  const { enabled } = useAssistantCodingToolsStore.getState();
  if (showsCodingTools({ threadRole: "assistant" }, scopedThreadKey(ref), enabled)) return;
  useTerminalUiStateStore.getState().setTerminalOpen(ref, false);
  useRightPanelStore.getState().closeCodingSurfaces(ref);
}

export function setShowCodingTools(ref: ScopedThreadRef, show: boolean) {
  const enabled = withAssistantCodingTools(readStored(), scopedThreadKey(ref), show);
  useAssistantCodingToolsStore.setState({ enabled });
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(enabled));
  } catch {}
  closeHiddenCodingViews(ref);
}
