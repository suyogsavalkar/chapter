import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { useProject } from "../../state/entities";
import { msg, useGT, useMessages } from "gt-react-native";
import { useAtomValue } from "@effect/atom-react";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { assistantHeaderSubtitle } from "@t3tools/client-runtime/assistant-identity";
import { canChangeThreadRole } from "@t3tools/client-runtime/state/models";
import { atomCommandFailureMessage } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  threadTitleSnoozes,
  threadTitleActions,
  threadTitleDeadline,
} from "@t3tools/client-runtime/state/thread-list";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { isAssistantThread } from "@t3tools/contracts/orchestrationV2";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { AssistantAvatar } from "../../components/AssistantAvatar";
import * as Dialog from "../../components/ui/Dialog";
import { serverEnvironment } from "../../state/server";
import { shellEnvironment } from "../../state/shell";
import {
  readEnvironmentScope,
  useEnvironmentScope,
  useEnvironmentScopeDenied,
} from "../../state/session";
import { useSetShowCodingTools } from "../../state/assistant-coding-tools";
import { useNowAfter } from "../../lib/clock";
import { PullRequestGlyph } from "../pull-requests/pullRequestGlyphs";
import { useThreadListActions } from "../home/useThreadListActions";
import { setThreadRole } from "./assistantThreads";
import { CustomSnoozeSheet } from "./CustomSnoozeSheet";
import { useThreadListNow } from "./use-thread-list-now";
import { useAtomCommand } from "../../state/use-atom-command";

import { AppBar } from "../../components/ui/AppBar";
import type { AppBarAction, AppBarMenu, AppBarMenuItem } from "../../components/ui/AppBar.types";
import {
  useAdaptiveWorkspaceLayout,
  useWorkspacePaneState,
} from "../layout/AdaptiveWorkspaceLayout";
import type { ThreadInspectorMode } from "./thread-inspector-navigation";
import { useWorkspaceBackNavigation } from "../layout/workspace/useAndroidWorkspaceNavigation";
import {
  threadTerminalMenu,
  useThreadGitMenuDefinition,
  type ThreadGitControlsProps,
} from "./ThreadGitControls";
import { useThreadServersMenu } from "./useThreadServersMenu";

export function ThreadHeader(props: {
  readonly thread?: EnvironmentThreadShell;
  readonly title: string;
  readonly subtitle: string;
  readonly subtitleAccent?: boolean;
  readonly gitControls: ThreadGitControlsProps;
  readonly activityMenu?: AppBarMenu | null;
  readonly onReturnToThread?: () => void;
  readonly draft?: boolean;
  readonly hasThreadCwd: boolean;
  readonly cwd: string | null;
  readonly inspectorMode: ThreadInspectorMode | null;
  readonly showCodingTools: boolean;
  readonly onOpenFilesInspector: () => void;
  /** The assistant's 24pt cover. Defaults to Skip's mark. */
  readonly avatar?: ReactNode;
  /** Adds the assistant's details to its title menu. */
  readonly onOpenAssistantDetails?: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const goBack = useWorkspaceBackNavigation();
  const { toggleAuxiliaryPane } = useAdaptiveWorkspaceLayout();
  const { panes } = useWorkspacePaneState();
  const allGitMenu = useThreadGitMenuDefinition(props.gitControls);
  const gitMenu = props.showCodingTools ? allGitMenu : null;
  const terminalMenu = props.showCodingTools ? threadTerminalMenu(props.gitControls, m) : null;
  const setShowCodingTools = useSetShowCodingTools();
  const environmentId = EnvironmentId.make(String(props.gitControls.environmentId));
  const serversMenu = useThreadServersMenu(
    {
      environmentId,
      threadId: ThreadId.make(props.gitControls.threadId),
    },
    terminalMenu !== null,
  );
  const serverConfig = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const denied = useEnvironmentScopeDenied(environmentId, AuthOrchestrationOperateScope);
  const thread = !denied && serverConfig ? props.thread : undefined;
  const project = useProject(thread ? scopeProjectRef(environmentId, thread.projectId) : null);
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const triage = useThreadListActions();
  const [customFor, setCustomFor] = useState<string | null>(null);
  const listNow = useThreadListNow(thread ? [thread] : []);
  const gateNow = useNowAfter(threadTitleDeadline(thread ?? null));
  const now = new Date(Math.max(Date.parse(listNow), gateNow)).toISOString();
  const menu = thread && threadTitleActions(thread, now);
  const snoozeKey = thread && menu?.snooze ? `${environmentId}:${thread.id}` : null;
  if (customFor !== null && customFor !== snoozeKey) setCustomFor(null);
  const titleMenu: AppBarMenuItem[] = [];
  if (thread && menu && serverConfig) {
    const pin = menu.pin;
    titleMenu.push({
      id: pin,
      ...(pin === "pinThread"
        ? { title: gt({ context: "verb, thread action" })`Pin`, icon: "pin" }
        : { title: gt({ context: "verb, thread action" })`Unpin`, icon: "pin.slash" }),
      onPress: () => void triage[pin](thread),
    });
    if (snoozeKey) {
      const date = new Date(now);
      const choices = threadTitleSnoozes(date, serverConfig.settings.snoozePresets, m);
      titleMenu.push({
        id: `${snoozeKey}:${date.toDateString()}`,
        title: gt`Snooze until`,
        icon: "clock",
        items: [
          ...choices.map(({ pick, ...item }) => ({
            ...item,
            onPress: () => {
              const until = pick();
              if (until) void triage.snoozeThread(thread, until);
              else
                Dialog.alert(
                  gt`Could not snooze thread`,
                  gt`That snooze time has passed. Choose another time.`,
                );
            },
          })),
          {
            id: "custom",
            title: gt({ context: "custom snooze time" })`Custom…`,
            onPress: () => setCustomFor(snoozeKey),
          },
        ],
      });
    }
    const assistant = isAssistantThread(thread);
    const id = menu.primary;
    const settle = { title: gt({ context: "verb, thread action" })`Settle`, icon: "checkmark" };
    const action =
      id === "unsnoozeThread"
        ? { title: gt`Wake thread`, icon: "clock" }
        : id === "unsettleThread"
          ? {
              title: gt({ context: "verb, thread action" })`Un-settle`,
              icon: "arrow.uturn.backward",
            }
          : settle;
    if (id !== "settleThread" || !assistant) {
      titleMenu.push({ id, ...action, onPress: () => void triage[id](thread) });
    }
    if (menu.settleSnoozed && !assistant) {
      titleMenu.push({
        id: "settleThread",
        ...settle,
        onPress: () => void triage.settleThread(thread),
      });
    }
    if (
      serverConfig.environment.capabilities.assistantThreads === true &&
      canOperate &&
      id !== "unsnoozeThread" &&
      canChangeThreadRole(thread, project)
    ) {
      titleMenu.push(
        assistant
          ? {
              id: "convert-to-regular",
              title: gt`Convert to regular thread`,
              icon: "bubble.left",
              onPress: () => void setThreadRole(thread, "standard"),
            }
          : {
              id: "convert-to-assistant",
              title: gt`Convert to assistant`,
              icon: "person.crop.circle",
              onPress: () => void setThreadRole(thread, "assistant"),
            },
      );
    }
  }
  const assistant = props.thread && isAssistantThread(props.thread) ? props.thread : null;
  if (assistant && props.onOpenAssistantDetails) {
    titleMenu.unshift({
      id: "assistant-details",
      title: gt`Assistant details`,
      icon: "person.crop.circle",
      onPress: props.onOpenAssistantDetails,
    });
  }
  const calmAssistant = assistant !== null && !props.showCodingTools;
  if (calmAssistant && props.activityMenu) {
    // The bar has no overflow menu then. Its details item is already at the top of this one.
    titleMenu.push(...props.activityMenu.items.filter((item) => item.id !== "thread-assistant"));
  }
  if (assistant) {
    titleMenu.push({
      id: "coding-tools",
      title: props.showCodingTools ? gt`Hide coding tools` : gt`Show coding tools`,
      icon: "chevron.left.forwardslash.chevron.right",
      onPress: () => setShowCodingTools(assistant, !props.showCodingTools),
    });
  }
  // The git menu holds this action while it shows.
  if (!props.showCodingTools && props.gitControls.onMergeBack) {
    titleMenu.push({
      id: "merge-back",
      title: gt`Merge back to source`,
      icon: PullRequestGlyph.merged,
      onPress: props.gitControls.onMergeBack,
    });
  }
  const openInEditor = useAtomCommand(shellEnvironment.openInEditor, { reportFailure: false });
  const filesVisible = props.inspectorMode === "files" && panes.auxiliaryPaneVisible;
  const detailsVisible = props.inspectorMode === "assistant" && panes.auxiliaryPaneVisible;
  const actions: AppBarAction[] = [];
  if (calmAssistant) {
    if (props.onOpenAssistantDetails) {
      actions.push({
        accessibilityLabel: detailsVisible ? gt`Close details` : gt`Assistant details`,
        icon: "sidebar.right",
        selected: detailsVisible,
        onPress: detailsVisible ? toggleAuxiliaryPane : props.onOpenAssistantDetails,
      });
    }
  } else if (props.hasThreadCwd) {
    actions.push({
      accessibilityLabel: filesVisible ? gt`Close files` : gt`Open files`,
      icon: "folder",
      selected: filesVisible,
      disabled: !props.gitControls.canOpenFiles,
      separateBackground: false,
      onPress: filesVisible ? toggleAuxiliaryPane : props.onOpenFilesInspector,
    });
  }
  if (props.showCodingTools && props.cwd && serverConfig?.availableEditors.includes("devin")) {
    actions.push({
      accessibilityLabel: gt`Open in ${{ editor: "Devin" }}`,
      icon: "desktopcomputer",
      subtitle: serverConfig.environment.label,
      overflowOnly: true,
      disabled: !canOperate,
      onPress: async () => {
        if (!props.cwd || !readEnvironmentScope(environmentId, AuthOrchestrationOperateScope))
          return;
        const result = await openInEditor({
          environmentId,
          input: { cwd: props.cwd, editor: "devin" },
        });
        if (AsyncResult.isFailure(result)) {
          Dialog.alert(gt`Open in ${{ editor: "Devin" }}`, atomCommandFailureMessage(result, m));
        }
      },
    });
  }
  const activityMenu = calmAssistant ? null : props.activityMenu;
  const threadMenu =
    gitMenu && activityMenu
      ? { ...gitMenu, items: [...activityMenu.items, ...gitMenu.items] }
      : (gitMenu ?? activityMenu);
  const menus = [
    threadMenu,
    terminalMenu && serversMenu
      ? { ...terminalMenu, items: [...terminalMenu.items, serversMenu] }
      : terminalMenu,
  ].filter((menu): menu is AppBarMenu => menu != null);

  const subtitle = assistant
    ? assistantHeaderSubtitle(
        props.subtitle,
        m(msg({ context: "badge, a persistent assistant" })`Assistant`),
      )
    : props.subtitle;

  const bar = (
    <AppBar
      title={props.title}
      titleMenu={{
        items: titleMenu,
        paneWidth: panes.contentPaneWidth,
        ...(assistant ? { avatar: <AssistantAvatar>{props.avatar}</AssistantAvatar> } : {}),
      }}
      subtitle={subtitle}
      subtitleAccent={props.subtitleAccent}
      onBackToList={goBack}
      backInSplitView={
        props.onReturnToThread
          ? {
              accessibilityLabel: gt`Return to chat`,
              icon: "chevron.left",
              onPress: props.onReturnToThread,
            }
          : undefined
      }
      actions={actions}
      menus={menus}
      hideBottomBorder
    />
  );
  if (!thread || !customFor || customFor !== snoozeKey) return bar;
  return (
    <>
      {bar}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 1 }}>
        <CustomSnoozeSheet
          onClose={() => setCustomFor(null)}
          onSnooze={(until) => void triage.snoozeThread(thread, until)}
        />
      </View>
    </>
  );
}
