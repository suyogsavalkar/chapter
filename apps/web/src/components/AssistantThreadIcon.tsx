import { resolveAssistantCover } from "@t3tools/client-runtime/assistant-cover";
import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import { T, useGT } from "gt-react";

import { AssistantCoverAvatar } from "./assistant/AssistantCoverAvatar";
import { SharedTooltipTrigger } from "./ui/shared-tooltip";

const COMPACT_COVER_SIZE = 16;

/** Marks an assistant's compact row with its Skip cover. */
export function AssistantThreadIcon(props: {
  readonly title: string;
  readonly assistantCover?: AssistantCover | undefined;
}) {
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
      <AssistantCoverAvatar
        cover={resolveAssistantCover(props)}
        name={props.title}
        size={COMPACT_COVER_SIZE}
      />
    </SharedTooltipTrigger>
  );
}
