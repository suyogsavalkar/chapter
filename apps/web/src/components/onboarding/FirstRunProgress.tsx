import type {
  FirstRunOpenStep,
  FirstRunStep,
  FirstRunStepProgress,
} from "@t3tools/client-runtime/first-run-steps";
import { useGT } from "gt-react";
import { CheckIcon } from "lucide-react";

import { cn } from "../../lib/utils";
import { InlineButton } from "../ui/button";

export function FirstRunProgress({
  steps,
  disabled,
  onOpen,
}: {
  readonly steps: ReadonlyArray<FirstRunStepProgress>;
  readonly disabled: boolean;
  readonly onOpen: (step: FirstRunOpenStep) => void;
}) {
  const gt = useGT();
  const labels: Record<FirstRunStep, string> = {
    connect: gt`Connect`,
    name: gt({ context: "setup step, naming the assistant" })`Name`,
    chat: gt({ context: "setup step, starting to chat" })`Chat`,
  };
  return (
    <ol aria-label={gt`Setup steps`} className="flex flex-wrap items-center gap-x-6 gap-y-2">
      {steps.map(({ step, status, canOpen }, index) => {
        const content = (
          <span className="flex min-h-8 items-center gap-2 text-sm">
            <span
              aria-hidden
              className={cn(
                "flex size-5 items-center justify-center rounded-full text-xs tabular-nums",
                status === "current"
                  ? "bg-foreground font-semibold text-background"
                  : status === "complete"
                    ? "text-success-foreground"
                    : "border border-border text-muted-foreground",
              )}
            >
              {status === "complete" ? <CheckIcon className="size-3.5" /> : index + 1}
            </span>
            <span className={status === "current" ? "text-foreground" : "text-muted-foreground"}>
              {labels[step]}
              {status === "complete" ? (
                <span className="sr-only">{gt({
                  context: "after a setup step's name",
                })`, done`}</span>
              ) : null}
            </span>
          </span>
        );
        return (
          <li key={step} aria-current={status === "current" ? "step" : undefined}>
            {canOpen && status !== "current" && step !== "chat" ? (
              <InlineButton tone="muted" disabled={disabled} onClick={() => onOpen(step)}>
                {content}
              </InlineButton>
            ) : (
              content
            )}
          </li>
        );
      })}
    </ol>
  );
}
