import { T, useGT } from "gt-react";
import { BriefcaseBusinessIcon } from "lucide-react";

import { SharedTooltipTrigger } from "./ui/shared-tooltip";

/** Marks an assistant's row. The bot icon already stands for running subagents there. */
export function AssistantThreadIcon() {
  const gt = useGT();
  return (
    <SharedTooltipTrigger
      render={
        <span
          role="img"
          aria-label={gt({ context: "thread role" })`Assistant`}
          className="inline-flex shrink-0 items-center"
        />
      }
      label={
        <>
          <T context="thread role">Assistant</T>
        </>
      }
    >
      <BriefcaseBusinessIcon aria-hidden className="size-3 shrink-0 text-icon-muted" />
    </SharedTooltipTrigger>
  );
}
