import { useAtomValue } from "@effect/atom-react";
import { useIsFocused, useNavigation, usePreventRemove } from "@react-navigation/native";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  type CreateFirstAssistantResult,
  firstAssistantFailureCopy,
} from "@t3tools/client-runtime/first-assistant";
import { canCreateFirstAssistant, firstRunProgress } from "@t3tools/client-runtime/first-run-steps";
import { subscriptionReadiness } from "@t3tools/client-runtime/state/subscription-readiness";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { isManagedDriverAllowed } from "@t3tools/contracts/managedPolicy";
import type { ServerConfig } from "@t3tools/contracts/server";
import { useGT, useMessages } from "gt-react-native";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppBar } from "../../components/ui/AppBar";
import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { ListInputRow } from "../../components/ui/ListInputRow";
import { ListSection } from "../../components/ui/ListSection";
import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import { useServerConfigs, useThreadShell } from "../../state/entities";
import { connectedEnvironmentIdsAtom, environmentIdentitiesAtom } from "../../state/presentation";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";
import { pushSettingsPage } from "../settings/settings-navigation";
import { waitForThreadShell } from "../threads/threadForkNavigation";
import { createFirstAssistant } from "./createFirstAssistant";
import {
  clearFirstAssistant,
  firstAssistantAtom,
  type PendingFirstAssistant,
  storeFirstAssistant,
  updateFirstAssistant,
} from "./firstAssistantStore";

const readiness = (config: ServerConfig | undefined) =>
  subscriptionReadiness(
    config?.providers.filter((provider) =>
      isManagedDriverAllowed(config.managedPolicy, provider.driver),
    ),
    config?.settings,
  );

/** The steps after Welcome: the computer's AI subscriptions, the assistant's name, then its chat. */
export function FirstAssistantRouteScreen() {
  const gt = useGT();
  const navigation = useNavigation();
  const pending = useAtomValue(firstAssistantAtom);
  const focused = useIsFocused();

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a sign-out from the pages above clears the request outside React, which leaves nothing to show here
  useEffect(() => {
    // Read live too: opening the chat clears the request, and must not close that chat.
    if (focused && pending === null && navigation.isFocused()) navigation.goBack();
  }, [focused, navigation, pending]);

  return (
    <View collapsable={false} className="flex-1 bg-screen">
      <AppBar title={gt`Get started`} onBack={() => navigation.goBack()} />
      {pending === null ? null : <FirstAssistantSteps pending={pending} />}
    </View>
  );
}

function FirstAssistantSteps({ pending }: { readonly pending: PendingFirstAssistant }) {
  const gt = useGT();
  const m = useMessages();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const selectDetail = useSelectWorkspaceDetail();
  const configs = useServerConfigs();
  const connectedIds = useAtomValue(connectedEnvironmentIdsAtom);
  const identities = useAtomValue(environmentIdentitiesAtom);
  const [busy, setBusy] = useState<"create" | "open" | null>(null);
  const [failure, setFailure] = useState<Extract<
    CreateFirstAssistantResult,
    { kind: "failed" }
  > | null>(null);
  const [repliedId, setRepliedId] = useState<EnvironmentId | null>(null);
  const [openFailed, setOpenFailed] = useState(false);

  // A removed computer cannot hold the assistant, so the choice starts over.
  const chosenId = identities.some(({ environmentId }) => environmentId === pending.environmentId)
    ? pending.environmentId
    : null;
  const environmentId =
    chosenId ??
    connectedIds.find((id) => readiness(configs.get(id)) === "ready") ??
    connectedIds[0] ??
    null;
  const connected = environmentId !== null && connectedIds.includes(environmentId);
  const computer =
    identities.find((identity) => identity.environmentId === environmentId)?.label ??
    gt`your computer`;
  const subscription = connected ? readiness(configs.get(environmentId)) : "checking";
  const threadRef = environmentId === null ? null : scopeThreadRef(environmentId, pending.threadId);
  const created =
    useThreadShell(threadRef) !== null || (repliedId !== null && repliedId === environmentId);
  const { current, steps } = firstRunProgress({
    openStep: pending.openStep,
    subscription,
    created,
  });
  const stepNumber = steps.findIndex(({ step }) => step === current) + 1;

  const goTo = (openStep: PendingFirstAssistant["openStep"]) => {
    updateFirstAssistant({ openStep, environmentId });
    void storeFirstAssistant();
  };
  const skipping = useRef(false);
  // Covers the header button, Android's Back and the iOS swipe. Links, a sign-out and opening the
  // chat are other actions, and pass.
  usePreventRemove(current === "name" || busy === "create", ({ data: { action } }) => {
    const isBack = action.type === "GO_BACK" || action.type === "POP";
    if (skipping.current || !isBack) navigation.dispatch(action);
    else if (busy === null) goTo("connect");
  });
  const skip = () => {
    skipping.current = true;
    navigation.goBack();
    clearFirstAssistant();
  };
  const open = async () => {
    if (threadRef === null) return;
    setBusy("open");
    setOpenFailed(false);
    // The reply arrives before the thread list does.
    if (!(await waitForThreadShell(threadRef))) {
      setOpenFailed(true);
      setBusy(null);
      return;
    }
    if (navigation.isFocused()) selectDetail({ name: "Thread", params: threadRef });
    clearFirstAssistant();
  };
  const create = async () => {
    if (environmentId === null) return;
    if (!canCreateFirstAssistant({ name: pending.name, subscription, busy: busy !== null })) return;
    setBusy("create");
    setFailure(null);
    updateFirstAssistant({ environmentId });
    // Stored before the first attempt, so a restart retries with the same thread.
    await storeFirstAssistant();
    const result = await createFirstAssistant({
      environmentId,
      threadId: pending.threadId,
      name: pending.name,
    });
    if (result.kind === "failed") {
      setFailure(result);
      setBusy(null);
      return;
    }
    setRepliedId(environmentId);
    await open();
  };

  const subscriptionText = !connected
    ? gt`Connecting to ${{ computer }}…`
    : subscription === "ready"
      ? gt`${{ computer }} is connected and has an AI subscription ready.`
      : subscription === "checking"
        ? gt`Checking the AI subscriptions on ${{ computer }}…`
        : subscription === "signIn"
          ? gt`${{ computer }} is connected, but its AI subscription needs a sign-in. Sign in on the computer, or in Providers here.`
          : gt`${{ computer }} is connected, but no AI subscription is ready there. Set one up on the computer, or in Providers here.`;

  return (
    <ScreenScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      // Without it, focusing the name field leaves the step's title under the app bar.
      scrollToOverflowEnabled
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        gap: 20,
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: Math.max(insets.bottom, 18) + 18,
      }}
    >
      <View className="gap-2">
        <Text textRole="footnote" className="text-foreground-muted">
          {gt`Step ${{ step: stepNumber }} of ${{ total: steps.length }}`}
        </Text>
        <Text accessibilityRole="header" textRole="title" className="font-t3-bold text-foreground">
          {current === "connect"
            ? gt`Connect an AI subscription`
            : current === "name"
              ? gt`Name your first assistant`
              : gt`${{ name: pending.name.trim() }} is ready`}
        </Text>
        <Text
          textRole="body"
          className="text-foreground-muted"
          accessibilityLiveRegion={current === "connect" ? "polite" : "none"}
        >
          {current === "connect"
            ? subscriptionText
            : current === "name"
              ? gt`Pick any name you like. Your assistant stays in your list, ready to pick up again.`
              : gt`Your assistant is waiting in its chat.`}
        </Text>
      </View>

      {current === "connect" ? (
        <View className="gap-2">
          <Button
            label={gt`Continue`}
            tone="primary"
            fullWidth
            disabled={subscription !== "ready"}
            onPress={() => goTo("name")}
          />
          {subscription === "needed" || subscription === "signIn" ? (
            <Button
              label={gt`Open Providers`}
              fullWidth
              onPress={() => pushSettingsPage(navigation, "SettingsProviderAccounts")}
            />
          ) : null}
          <Button label={gt`Skip for now`} tone="text" fullWidth onPress={skip} />
        </View>
      ) : current === "name" ? (
        <>
          <ListSection
            problem={
              failure === null
                ? undefined
                : [m(firstAssistantFailureCopy(failure.reason)), failure.detail]
                    .filter((line) => line !== null)
                    .join("\n")
            }
            {...(failure === null && subscription !== "ready"
              ? {
                  footer:
                    subscription === "checking"
                      ? subscriptionText
                      : subscription === "signIn"
                        ? gt`Your AI subscription needs a sign-in. Go back to sign in.`
                        : gt`No AI subscription is ready right now. Go back to connect one.`,
                }
              : {})}
          >
            <ListInputRow
              accessibilityLabel={gt`Assistant name`}
              placeholder={gt`For example, Maya`}
              value={pending.name}
              autoFocus
              disabled={busy !== null}
              returnKeyType="done"
              onChangeText={(name) => updateFirstAssistant({ name })}
              onEndEditing={() => void storeFirstAssistant()}
              onSubmit={() => void create()}
            />
          </ListSection>
          <View className="gap-2">
            <Button
              label={failure === null ? gt`Create and start chatting` : gt`Try again`}
              tone="primary"
              fullWidth
              loading={busy !== null}
              disabled={!canCreateFirstAssistant({ name: pending.name, subscription, busy: false })}
              onPress={() => void create()}
            />
            <Button
              label={gt({ context: "verb, returns to the previous setup step" })`Back`}
              tone="text"
              fullWidth
              disabled={busy !== null}
              onPress={() => goTo("connect")}
            />
            <Button
              label={gt`Skip for now`}
              tone="text"
              fullWidth
              disabled={busy !== null}
              onPress={skip}
            />
          </View>
        </>
      ) : (
        <View className="gap-3">
          {openFailed ? (
            <Text accessibilityRole="alert" className="text-danger-foreground">
              {gt`Your assistant was created, but its chat hasn't loaded yet. Try again.`}
            </Text>
          ) : null}
          <Button
            label={gt`Start chatting`}
            tone="primary"
            fullWidth
            loading={busy !== null}
            onPress={() => void open()}
          />
        </View>
      )}
    </ScreenScrollView>
  );
}
