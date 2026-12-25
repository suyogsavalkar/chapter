import type { ReactNode } from "react";

import { SkipMark } from "./SkipMark";

/** The 24px square that stands for an assistant beside its name. A cover replaces Skip's mark. */
export function AssistantAvatar({ children }: { readonly children?: ReactNode }) {
  return (
    <span
      aria-hidden
      data-assistant-avatar
      className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground"
    >
      {children ?? <SkipMark className="size-4" />}
    </span>
  );
}
