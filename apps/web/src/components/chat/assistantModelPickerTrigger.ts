import type { ScopedThreadRef } from "@t3tools/contracts/environment";

import { useRightPanelStore } from "../../rightPanelStore";
import { markOpenToEffort } from "./composerEventScope";

const findTrigger = (ownerDocument: Document) =>
  ownerDocument.querySelector<HTMLButtonElement>(
    "[data-assistant-model-picker] button[data-chat-provider-model-picker]:not(:disabled)",
  );

export function isAssistantModelPickerOpen(ownerDocument: Document): boolean {
  return findTrigger(ownerDocument)?.getAttribute("aria-expanded") === "true";
}

/** Shows the assistant's details and opens the model picker there, where its composer has none. */
export function openAssistantModelPicker(
  threadRef: ScopedThreadRef,
  ownerWindow: Window,
  target?: "effort",
): void {
  useRightPanelStore.getState().open(threadRef, "assistant-details");
  // The panel may have been closed, so its trigger exists only after React commits.
  ownerWindow.requestAnimationFrame(() => {
    const trigger = findTrigger(ownerWindow.document);
    if (!trigger) return;
    if (target === "effort") markOpenToEffort(trigger);
    else if (trigger.getAttribute("aria-expanded") === "true") return;
    trigger.click();
  });
}

export function toggleAssistantModelPicker(threadRef: ScopedThreadRef, ownerWindow: Window): void {
  if (isAssistantModelPickerOpen(ownerWindow.document)) {
    findTrigger(ownerWindow.document)?.click();
  } else {
    openAssistantModelPicker(threadRef, ownerWindow);
  }
}
