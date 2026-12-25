import { useIsFocused } from "@react-navigation/native";
import { use, useEffect, useRef, type RefObject } from "react";

import type { ComposerEditorHandle } from "../../native/T3ComposerEditor.types";
import { NativeWorkspaceTabActivityContext } from "../../native/v5-workspace-context";

/**
 * Raises the keyboard once, when a brand-new assistant chat first comes to the front. Coming back
 * to the chat leaves the keyboard alone. A component of its own, so focus changes do not
 * re-render the thread body.
 */
export function EmptyAssistantChatFocus(props: {
  readonly enabled: boolean;
  readonly editorRef: RefObject<ComposerEditorHandle | null>;
}) {
  const { enabled, editorRef } = props;
  // A workspace tab that is mounted but not shown still reports its screen as focused.
  const tabActive = use(NativeWorkspaceTabActivityContext)?.active ?? true;
  const inFront = useIsFocused() && tabActive;
  const decidedRef = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- focuses the native composer editor on the frame after the chat first shows
  useEffect(() => {
    if (!inFront || decidedRef.current) return;
    const frame = requestAnimationFrame(() => {
      decidedRef.current = true;
      if (enabled) editorRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [editorRef, enabled, inFront]);
  return null;
}
