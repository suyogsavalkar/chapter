import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { BriefcaseBusinessIcon } from "lucide-react";

import { cn } from "~/lib/utils";

export interface AssistantAvatarProps {
  /** Whose cover to draw. */
  readonly threadRef: ScopedThreadRef;
  /** `row` is a sidebar row's 36px tile, `panel` the details tab's 120px one. */
  readonly size: "row" | "panel";
}

/** An assistant's picture. The name always stands beside it, so it is decorative. */
export function AssistantAvatar({ threadRef, size }: AssistantAvatarProps) {
  return (
    <span
      aria-hidden
      data-assistant-avatar={threadRef.threadId}
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden border border-border/60 bg-muted text-icon-muted",
        size === "row" ? "size-9 rounded-xl" : "size-30 rounded-2xl",
      )}
    >
      <BriefcaseBusinessIcon className={size === "row" ? "size-4" : "size-10"} />
    </span>
  );
}
