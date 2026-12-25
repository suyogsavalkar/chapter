import type { FirstRunFacts } from "@t3tools/client-runtime/first-run-steps";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { part, plural, T, useGT } from "gt-react";

import { Button, InlineButton } from "../ui/button";
import { FirstRunHeading } from "./FirstRunHeading";
import { WelcomeAgentsSection } from "./WelcomeAgentsSection";
import { WelcomePhoneSection } from "./WelcomePhoneSection";

const ignoreImportSource = () => {};

export function FirstRunConnectStep({
  environmentId,
  label,
  isPrimary,
  subscription,
  readyCount,
  showPhone,
  skipping,
  onContinue,
  onSkip,
}: {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly isPrimary: boolean;
  readonly subscription: FirstRunFacts["subscription"];
  readonly readyCount: number;
  readonly showPhone: boolean;
  readonly skipping: boolean;
  readonly onContinue: () => void;
  readonly onSkip: () => void;
}) {
  const gt = useGT();
  const status =
    subscription === "ready"
      ? gt`${plural(
          { count: readyCount },
          {
            one: part`${{ count: readyCount }} subscription ready. You can add more later in Settings.`,
            other: part`${{ count: readyCount }} subscriptions ready. You can add more later in Settings.`,
          },
        )}`
      : subscription === "checking"
        ? gt`Checking what's already connected…`
        : subscription === "signIn"
          ? gt`A subscription needs a sign-in. Sign in to continue.`
          : gt`Connect one to continue.`;
  return (
    <>
      <FirstRunHeading>
        {isPrimary
          ? gt`Connect an AI subscription`
          : gt`Connect an AI subscription on ${{ computer: label }}`}
      </FirstRunHeading>
      <p className="mt-2 max-w-prose text-sm text-muted-foreground">
        <T>Chapter works with the AI you already pay for. One is enough to start.</T>
      </p>
      <div className="mt-6 border-y border-border/60 py-3">
        <WelcomeAgentsSection
          firstRun
          environmentId={environmentId}
          label={label}
          isPrimary={isPrimary}
          setupInstanceId={undefined}
          onImportSourceEnabled={ignoreImportSource}
        />
      </div>
      {subscription === "ready" && showPhone ? (
        <WelcomePhoneSection environmentId={environmentId} />
      ) : null}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
        <div className="flex items-center gap-3 text-sm">
          <InlineButton tone="muted" disabled={skipping} onClick={onSkip}>
            <T>Skip for now</T>
          </InlineButton>
          <Button disabled={skipping || subscription !== "ready"} onClick={onContinue}>
            <T>Continue</T>
          </Button>
        </div>
      </div>
    </>
  );
}
