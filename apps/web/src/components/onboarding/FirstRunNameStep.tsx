import {
  type CreateFirstAssistantResult,
  firstAssistantFailureCopy,
} from "@t3tools/client-runtime/first-assistant";
import {
  canCreateFirstAssistant,
  type FirstRunFacts,
} from "@t3tools/client-runtime/first-run-steps";
import { T, useGT, useMessages } from "gt-react";
import { useId } from "react";

import { Button, InlineButton } from "../ui/button";
import { Input } from "../ui/input";

export function FirstRunNameStep({
  name,
  subscription,
  busy,
  failure,
  onNameChange,
  onCreate,
  onBack,
  onSkip,
}: {
  readonly name: string;
  readonly subscription: FirstRunFacts["subscription"];
  readonly busy: boolean;
  readonly failure: Extract<CreateFirstAssistantResult, { kind: "failed" }> | null;
  readonly onNameChange: (name: string) => void;
  readonly onCreate: () => void;
  readonly onBack: () => void;
  readonly onSkip: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const errorId = useId();
  const waiting =
    subscription === "checking"
      ? gt`Checking your AI subscription…`
      : subscription === "signIn"
        ? gt`Your AI subscription needs a sign-in. Go back to sign in.`
        : subscription === "needed"
          ? gt`No AI subscription is ready right now. Go back to connect one.`
          : null;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (canCreateFirstAssistant({ name, subscription, busy })) onCreate();
      }}
    >
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        <T>Name your first assistant</T>
      </h1>
      <p className="mt-2 max-w-prose text-sm text-muted-foreground">
        <T>Pick any name you like. Your assistant stays in your list, ready to pick up again.</T>
      </p>
      <div className="mt-6 max-w-md">
        <Input
          aria-label={gt`Assistant name`}
          aria-describedby={failure === null ? undefined : errorId}
          autoFocus
          placeholder={gt`For example, Maya`}
          value={name}
          disabled={busy}
          onChange={(event) => onNameChange(event.target.value)}
        />
      </div>
      {failure !== null ? (
        <div id={errorId} role="alert" className="mt-3 max-w-prose text-sm">
          <p className="text-destructive">{m(firstAssistantFailureCopy(failure.reason))}</p>
          {failure.detail === null ? null : (
            <p className="mt-1 text-muted-foreground">{failure.detail}</p>
          )}
        </div>
      ) : waiting !== null ? (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          {waiting}
        </p>
      ) : null}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 text-sm">
        <InlineButton type="button" tone="muted" disabled={busy} onClick={onBack}>
          <T context="verb, returns to the previous setup step">Back</T>
        </InlineButton>
        <div className="flex items-center gap-3">
          <InlineButton type="button" tone="muted" disabled={busy} onClick={onSkip}>
            <T>Skip for now</T>
          </InlineButton>
          <Button type="submit" disabled={!canCreateFirstAssistant({ name, subscription, busy })}>
            {busy
              ? gt`Creating…`
              : failure === null
                ? gt`Create and start chatting`
                : gt`Try again`}
          </Button>
        </div>
      </div>
    </form>
  );
}
