import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { flushSync } from "react-dom";

import { useRightPanelStore } from "../../rightPanelStore";
import { markOpenToEffort } from "./composerEventScope";

const findTrigger = (ownerDocument: Document) =>
  ownerDocument.querySelector<HTMLButtonElement>(
    "[data-assistant-model-picker] button[data-chat-provider-model-picker]:not(:disabled)",
  );

const SHOW_DETAILS_EVENT = "assistant-show-details";

/** A ref for the open editor of the details panel: `showDetails` runs when the picker behind it is asked for. */
export function onAssistantDetailsRequested(showDetails: () => void) {
  return (editor: HTMLElement | null) => {
    if (!editor) return;
    // The picker's trigger must be on screen by the time the event returns.
    const handle = () => flushSync(showDetails);
    editor.addEventListener(SHOW_DETAILS_EVENT, handle);
    return () => editor.removeEventListener(SHOW_DETAILS_EVENT, handle);
  };
}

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
    ownerWindow.document
      .querySelector("[data-assistant-editor]")
      ?.dispatchEvent(new Event(SHOW_DETAILS_EVENT));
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
