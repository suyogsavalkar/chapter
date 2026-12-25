import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { BriefcaseBusinessIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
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

/** An assistant's picture. The name always stands beside it, so it is decorative. */
export function AssistantAvatar(props: AssistantAvatarProps) {
  if (props.size !== undefined) {
    return (
      <span
        aria-hidden
        data-assistant-avatar={props.threadRef.threadId}
        className={cn(
          "flex shrink-0 items-center justify-center overflow-hidden border border-border/60 bg-muted text-icon-muted",
          props.size === "row" ? "size-9 rounded-xl" : "size-30 rounded-2xl",
        )}
      >
        <BriefcaseBusinessIcon className={props.size === "row" ? "size-4" : "size-10"} />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      data-assistant-avatar
      className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground"
    >
      {props.children ?? <SkipMark className="size-4" />}
    </span>
  );
}
