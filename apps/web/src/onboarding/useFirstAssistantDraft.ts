import type { FirstAssistantDraft } from "@t3tools/client-runtime/first-assistant";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useEffect, useState } from "react";

import {
  readLocalStorageValue,
  useLocalStorage,
  writeLocalStorageValue,
} from "../hooks/useLocalStorage";
import { newThreadId } from "../lib/utils";
import { firstAssistantDraftKey, StoredFirstAssistantDraft } from "./welcomeState";

export const readFirstAssistantDraft = (environmentId: EnvironmentId) =>
  readLocalStorageValue(firstAssistantDraftKey(environmentId), null, StoredFirstAssistantDraft);

/** One draft per computer, shared by every window, so two of them name the same assistant. */
export function useFirstAssistantDraft(environmentId: EnvironmentId) {
  const key = firstAssistantDraftKey(environmentId);
  const [stored] = useLocalStorage(key, null, StoredFirstAssistantDraft);
  const [initial] = useState<FirstAssistantDraft>(() => ({
    threadId: newThreadId(),
    name: "",
    openStep: "connect",
  }));
  // A full quota keeps the value for this session, so it cannot undo what was typed.
  const write = (update: (current: FirstAssistantDraft | null) => FirstAssistantDraft | null) =>
    writeLocalStorageValue(key, update, null, StoredFirstAssistantDraft, { keepRejected: true });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- storage is what other windows read, so the thread id must be there before anyone submits
  useEffect(() => {
    writeLocalStorageValue(
      firstAssistantDraftKey(environmentId),
      (current: FirstAssistantDraft | null) => current ?? initial,
      null,
      StoredFirstAssistantDraft,
      { keepRejected: true },
    );
  }, [environmentId, initial]);

  return {
    draft: stored ?? initial,
    /** The latest one, which another window can have replaced since the last render. */
    readDraft: () => readFirstAssistantDraft(environmentId) ?? stored ?? initial,
    updateDraft: (change: Partial<Pick<FirstAssistantDraft, "name" | "openStep">>) =>
      write((current) => ({ ...(current ?? initial), ...change })),
    clearDraft: () => write(() => null),
  };
}
