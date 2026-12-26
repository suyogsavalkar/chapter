import { resolveAssistantCover } from "@t3tools/client-runtime/assistant-cover";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ReactNode } from "react";
import { View } from "react-native";

import { AssistantCoverAvatar } from "../features/assistants/AssistantCoverAvatar";
import { useQuietThreadShell } from "../state/entities";
import { SkipMark } from "./SkipMark";

export type AssistantAvatarProps =
  | {
      /** Whose cover to draw. */
      readonly threadRef: ScopedThreadRef;
      /** `row` is a list row's 48pt tile, `panel` the details screen's 120pt one. */
      readonly size: "row" | "panel";
      readonly children?: undefined;
    }
  | {
      readonly threadRef?: undefined;
      readonly size?: undefined;
      readonly children?: ReactNode;
    };

const INLINE_AVATAR_SIZE = 24;

function AssistantCoverTile(props: {
  readonly threadRef: ScopedThreadRef;
  readonly size: "row" | "panel";
}) {
  const thread = useQuietThreadShell(props.threadRef);
  const pixelSize = props.size === "row" ? 48 : 120;
  return (
    <View
      nativeID={`assistant-avatar-${props.size}-${props.threadRef.threadId}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="shrink-0 items-center justify-center overflow-hidden border-continuous bg-subtle-strong"
      // The cover's own corners. A rounder tile would cut into its title.
      style={{ width: pixelSize, height: pixelSize, borderRadius: pixelSize * 0.14 }}
    >
      {thread ? (
        <AssistantCoverAvatar
          cover={resolveAssistantCover(thread)}
          name={thread.title}
          size={pixelSize}
        />
      ) : (
        <SkipMark size={props.size === "row" ? 26 : 48} colorClassName="accent-icon" />
      )}
    </View>
  );
}

/** An assistant's picture. The name always stands beside it, so it is decorative. */
export function AssistantAvatar(props: AssistantAvatarProps) {
  if (props.size !== undefined) {
    return <AssistantCoverTile threadRef={props.threadRef} size={props.size} />;
  }
  return (
    <View
      accessible={false}
      className="shrink-0 items-center justify-center overflow-hidden rounded-md bg-subtle"
      style={{ width: INLINE_AVATAR_SIZE, height: INLINE_AVATAR_SIZE }}
    >
      {props.children ?? <SkipMark size={16} colorClassName="accent-icon-muted" />}
    </View>
  );
}
