import { resolveAssistantCover } from "@t3tools/client-runtime/assistant-cover";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { useQuietThreadShell } from "~/state/entities";
import { AssistantCoverAvatar } from "./assistant/AssistantCoverAvatar";
import { SkipMark } from "./SkipMark";

export type AssistantAvatarProps =
  | {
      /** Whose cover to draw. */
      readonly threadRef: ScopedThreadRef;
      /** `row` is a sidebar row's 36px tile, `panel` the details tab's 120px one. */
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
  const shell = useQuietThreadShell(props.threadRef);
  const pixelSize = props.size === "row" ? 36 : 120;
  return (
    <span
      aria-hidden
      data-assistant-avatar={props.threadRef.threadId}
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden bg-muted text-icon-muted",
        props.size === "row" ? "rounded-xl" : "rounded-2xl",
      )}
      style={{ width: pixelSize, height: pixelSize }}
    >
      {shell ? (
        <AssistantCoverAvatar
          cover={resolveAssistantCover(shell)}
          name={shell.title}
          size={pixelSize}
          className="rounded-none"
        />
      ) : (
        <SkipMark className={props.size === "row" ? "size-5" : "size-12"} />
      )}
    </span>
  );
}

/** An assistant's picture. The name always stands beside it, so it is decorative. */
export function AssistantAvatar(props: AssistantAvatarProps) {
  if (props.size !== undefined) {
    return <AssistantCoverTile threadRef={props.threadRef} size={props.size} />;
  }
  return (
    <span
      aria-hidden
      data-assistant-avatar
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground"
      style={{ width: INLINE_AVATAR_SIZE, height: INLINE_AVATAR_SIZE }}
    >
      {props.children ?? <SkipMark className="size-4" />}
    </span>
  );
}
