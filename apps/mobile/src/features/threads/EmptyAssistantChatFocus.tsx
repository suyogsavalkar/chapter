import { useIsFocused } from "@react-navigation/native";
import { use, useEffect, type RefObject } from "react";

import type { ComposerEditorHandle } from "../../native/T3ComposerEditor.types";
import { NativeWorkspaceTabActivityContext } from "../../native/v5-workspace-context";

const MAX_REMEMBERED_CHATS = 200;
// Outlives the thread body, which remounts whenever another chat was shown in between.
const focusedChats = new Set<string>();

function rememberFocusedChat(threadKey: string) {
  focusedChats.add(threadKey);
  if (focusedChats.size <= MAX_REMEMBERED_CHATS) return;
  const [oldest] = focusedChats;
  if (oldest !== undefined) focusedChats.delete(oldest);
}

/**
 * Raises the keyboard once per chat, when a brand-new assistant chat is in front and ready to type in.
 * Coming back to the chat leaves the keyboard alone. A component of its own, so focus changes do not
 * re-render the thread body.
 */
export function EmptyAssistantChatFocus(props: {
  readonly threadKey: string;
  readonly enabled: boolean;
  readonly editorRef: RefObject<ComposerEditorHandle | null>;
}) {
  const { threadKey, enabled, editorRef } = props;
  // A workspace tab that is mounted but not shown still reports its screen as focused.
  const tabActive = use(NativeWorkspaceTabActivityContext)?.active ?? true;
  const inFront = useIsFocused() && tabActive;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- focuses the native composer editor on the frame after the chat first shows
  useEffect(() => {
    if (!enabled || !inFront || focusedChats.has(threadKey)) return;
    const frame = requestAnimationFrame(() => {
      if (editorRef.current === null) return;
      rememberFocusedChat(threadKey);
      editorRef.current.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [editorRef, enabled, inFront, threadKey]);
  return null;
}
