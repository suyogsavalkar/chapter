import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { CreateFirstAssistantResult } from "@t3tools/client-runtime/first-assistant";
import { firstRunProgress } from "@t3tools/client-runtime/first-run-steps";
import { AuthRelayReadScope, AuthRelayWriteScope } from "@t3tools/contracts/auth";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { T, useGT } from "gt-react";
import { useState } from "react";

import { hasCloudPublicConfig } from "../../cloud/publicConfig";
import { isElectron } from "../../env";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { completeOnboarding, isOnboardingComplete } from "../../onboarding/firstRun";
import { useCreateFirstAssistant } from "../../onboarding/useCreateFirstAssistant";
import { useFirstAssistantDraft } from "../../onboarding/useFirstAssistantDraft";
import { useWelcomeAgents } from "../../onboarding/useWelcomeAgents";
import { welcomeOffersPhone } from "../../onboarding/welcomePage.logic";
import { useThreadShell, waitForThreadShell } from "../../state/entities";
import { useEnvironmentIdentities, usePrimaryEnvironmentId } from "../../state/environments";
import { useManagedPolicy } from "../../state/managedPolicy";
import { useEnvironmentScope } from "../../state/session";
import { Button } from "../ui/button";
import { SidebarInset } from "../ui/sidebar";
import { toastManager } from "../ui/toast";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { FirstRunConnectStep } from "./FirstRunConnectStep";
import { FirstRunHeading } from "./FirstRunHeading";
import { FirstRunNameStep } from "./FirstRunNameStep";
import { FirstRunProgress } from "./FirstRunProgress";

/**
 * First launch: connect an AI subscription, name an assistant, then land in its chat. The
 * Welcome page keeps the rest of setup, such as importing projects, for later visits.
 */
export function FirstRunSetup({
  environmentId,
  onOpenAssistant,
  onSkip,
  onDoneElsewhere,
}: {
  readonly environmentId: EnvironmentId;
  // Each resolves once the app has moved on. The steps stay up and busy until then.
  readonly onOpenAssistant: (threadRef: ScopedThreadRef) => Promise<void>;
  readonly onSkip: () => Promise<void>;
  readonly onDoneElsewhere: () => Promise<void>;
}) {
  const gt = useGT();
  const { draft, readDraft, updateDraft, clearDraft } = useFirstAssistantDraft(environmentId);
  const [pending, setPending] = useState<"create" | "open" | "skip" | null>(null);
  const [failure, setFailure] = useState<Extract<
    CreateFirstAssistantResult,
    { kind: "failed" }
  > | null>(null);
  const [repliedId, setRepliedId] = useState<ThreadId | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const threadRef = scopeThreadRef(environmentId, draft.threadId);
  // The list also shows an assistant whose create reply was lost, or was cut short by a reload.
  const assistant = useThreadShell(threadRef);
  const created = assistant !== null || repliedId === draft.threadId;
  // Another window clears the draft, and the name in it, when it finishes first.
  const name = assistant?.title ?? draft.name.trim();
  const { subscription, readyCount } = useWelcomeAgents(environmentId);
  const { current, steps } = firstRunProgress({ openStep: draft.openStep, subscription, created });

  const label =
    useEnvironmentIdentities().find((environment) => environment.environmentId === environmentId)
      ?.label ?? gt`this computer`;
  const isPrimary = usePrimaryEnvironmentId() === environmentId;
  const canReadRelay = useEnvironmentScope(environmentId, AuthRelayReadScope);
  const canWriteRelay = useEnvironmentScope(environmentId, AuthRelayWriteScope);
  const showPhone = welcomeOffersPhone({
    isPrimary,
    cloud: hasCloudPublicConfig(),
    canShare: canReadRelay && canWriteRelay,
    policy: useManagedPolicy(environmentId),
  });

  const createAssistant = useCreateFirstAssistant();
  const saveCompletion = () =>
    completeOnboarding().then(
      () => true,
      () => false,
    );

  // The draft goes last: without it the steps would start over while the next page loads.
  const leave = async (navigateAway: () => Promise<void>) => {
    const left = await navigateAway().then(
      () => true,
      () => false,
    );
    if (left) clearDraft();
    setPending(null);
    return left;
  };

  const open = async (openedRef = threadRef) => {
    setPending("open");
    setOpenError(null);
    // The reply arrives before the thread list does, and the route sends an unlisted thread home.
    if (!(await waitForThreadShell(openedRef))) {
      setOpenError(gt`Your assistant was created, but its chat hasn't loaded yet. Try again.`);
      setPending(null);
      return;
    }
    if (!(await saveCompletion())) {
      setOpenError(gt`Your settings could not be saved. Try again.`);
      setPending(null);
      return;
    }
    if (!(await leave(() => onOpenAssistant(openedRef)))) {
      setOpenError(gt`Your assistant was created, but its chat could not be opened. Try again.`);
    }
  };

  const create = async () => {
    setPending("create");
    setFailure(null);
    // Another window can have finished or skipped setup since this one opened.
    if (await isOnboardingComplete().catch(() => false)) {
      // This one still counts setup as unfinished, and Home would send it straight back here.
      await saveCompletion();
      await leave(onDoneElsewhere);
      return;
    }
    const { threadId, name } = readDraft();
    const result = await createAssistant({ environmentId, threadId, name });
    if (result.kind === "failed") {
      setFailure(result);
      setPending(null);
      return;
    }
    setRepliedId(threadId);
    await open(result.threadRef);
  };

  const skip = async () => {
    setPending("skip");
    if (!(await saveCompletion())) {
      toastManager.add({
        type: "error",
        title: gt`Could not finish setup`,
        description: gt`Your settings could not be saved. Try again.`,
      });
      setPending(null);
      return;
    }
    await leave(onSkip);
  };

  return (
    <SidebarInset
      {...workspaceAreaProps("home", 1, gt`Welcome`)}
      role="main"
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        {/* The desktop window only moves where CSS opts in, so keep a titlebar strip. */}
        {isElectron ? <WorkspacePageHeader electron /> : null}
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-gutter-both">
          <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col px-6 pt-12 pb-8 sm:pt-20">
            <div className="mb-8">
              <FirstRunProgress
                steps={steps}
                disabled={pending !== null}
                onOpen={(openStep) => updateDraft({ openStep })}
              />
            </div>
            {current === "connect" ? (
              <FirstRunConnectStep
                environmentId={environmentId}
                label={label}
                isPrimary={isPrimary}
                subscription={subscription}
                readyCount={readyCount}
                showPhone={showPhone}
                skipping={pending !== null}
                onContinue={() => updateDraft({ openStep: "name" })}
                onSkip={() => void skip()}
              />
            ) : current === "name" ? (
              <FirstRunNameStep
                name={draft.name}
                subscription={subscription}
                busy={pending !== null}
                failure={failure}
                onNameChange={(name) => updateDraft({ name })}
                onCreate={() => void create()}
                onBack={() => updateDraft({ openStep: "connect" })}
                onSkip={() => void skip()}
              />
            ) : (
              <>
                <FirstRunHeading>{gt`${{ name }} is ready`}</FirstRunHeading>
                {openError === null ? null : (
                  <p role="alert" className="mt-3 text-destructive text-sm">
                    {openError}
                  </p>
                )}
                <div className="mt-6">
                  <Button disabled={pending !== null} onClick={() => void open()}>
                    {pending === null ? <T>Start chatting</T> : gt`Opening…`}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </SidebarInset>
  );
}
