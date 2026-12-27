import { T } from "gt-react";
import { ArrowLeftIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "../ui/button";
import { onAssistantDetailsRequested } from "./assistantModelPickerTrigger";

export const ASSISTANT_CARD_CLASS =
  "flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-lg border border-border/60 bg-card px-3 py-2 text-left text-sm text-card-foreground";
export const ASSISTANT_CARD_BUTTON_CLASS = `${ASSISTANT_CARD_CLASS} cursor-pointer outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`;

export function AssistantDetailsSection(props: {
  readonly label: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-1.5">
      <h3 className="text-xs font-medium text-muted-foreground">{props.label}</h3>
      {props.children}
    </section>
  );
}

/** An editor drawn in place of the details. While not `active` it stays mounted but hidden. */
export function AssistantEditorFrame(props: {
  readonly active: boolean;
  readonly backDisabled?: boolean;
  readonly onBack: () => void;
  /** Shows the details without closing the editor. */
  readonly onSetAside: () => void;
  readonly children: ReactNode;
}) {
  return (
    <div
      ref={props.active ? onAssistantDetailsRequested(props.onSetAside) : undefined}
      data-assistant-editor={props.active || undefined}
      className={props.active ? "flex min-h-0 flex-1 flex-col" : "hidden"}
    >
      <div className="flex shrink-0 items-center p-2">
        <Button
          variant="ghost-muted"
          size="xs"
          disabled={props.backDisabled === true}
          onClick={props.onBack}
        >
          <ArrowLeftIcon />
          <T>Assistant details</T>
        </Button>
      </div>
      {props.children}
    </div>
  );
}
