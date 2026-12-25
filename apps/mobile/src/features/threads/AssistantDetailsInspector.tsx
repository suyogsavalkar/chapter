import {
  canEditAssistantCover,
  resolveAssistantCover,
} from "@t3tools/client-runtime/assistant-cover";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { resolveProviderInstanceDisplayName } from "@t3tools/client-runtime/state/provider-instance-display";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { resolveSubagentMetadata } from "@t3tools/client-runtime/state/subagent-display";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { isAssistantThread } from "@t3tools/contracts/orchestrationV2";
import { msg, part, plural, useGT, useMessages } from "gt-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AssistantAvatar, type AssistantAvatarProps } from "../../components/AssistantAvatar";
import { ProviderIcon } from "../../components/ProviderIcon";
import { AppBar } from "../../components/ui/AppBar";
import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import * as Dialog from "../../components/ui/Dialog";
import { groupedListInsets } from "../../components/ui/listMetrics";
import { ListRow } from "../../components/ui/ListRow";
import { ListRowLayout } from "../../components/ui/ListRowLayout";
import { ListSection } from "../../components/ui/ListSection";
import { ListToggleRow } from "../../components/ui/ListToggleRow";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { SheetPane } from "../../components/ui/SheetPane";
import { NativeScrollView } from "../../native/NativeScrollViewMarker";
import { useSetShowCodingTools, useShowCodingTools } from "../../state/assistant-coding-tools";
import { useEnvironmentServerConfig, useProject, useQuietThreadShell } from "../../state/entities";
import { useEnvironmentScope } from "../../state/session";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { AssistantCoverEditor } from "../assistants/AssistantCoverEditor";
import { useThreadListActions } from "../home/useThreadListActions";
import { useThreadHasSubagents } from "./ThreadAgentsSheet";

export interface AssistantCoverEditorProps {
  readonly threadRef: ScopedThreadRef;
  /** Returns to the details. */
  readonly onDone: () => void;
}

interface AssistantDetailsInspectorProps {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly onOpenTasks: () => void;
  /** Absent while the assistant has no folder to browse. */
  readonly onOpenFiles?: (() => void) | undefined;
  readonly renderAvatar?: ((props: AssistantAvatarProps) => ReactNode) | undefined;
  /**
   * Override drawn in place of the details while editing the cover. Defaults to the built-in Skip
   * cover editor when the user can operate and the server advertises `assistantCovers`.
   */
  readonly renderCoverEditor?: ((props: AssistantCoverEditorProps) => ReactNode) | undefined;
}

function DefaultAssistantCoverEditor(props: AssistantCoverEditorProps) {
  const { threadRef, onDone } = props;
  const m = useMessages();
  const thread = useQuietThreadShell(threadRef);
  const updateMetadata = useAtomCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  const [saving, setSaving] = useState(false);

  if (!thread || !isAssistantThread(thread)) return null;

  const handleSave = async (cover: AssistantCover) => {
    if (saving) return;
    setSaving(true);
    const result = await updateMetadata({
      environmentId: threadRef.environmentId,
      input: { threadId: threadRef.threadId, assistantCover: cover },
    });
    setSaving(false);
    if (result._tag === "Success") {
      onDone();
      return;
    }
    if (isAtomCommandInterrupted(result)) return;
    Dialog.alert(
      m(msg("Could not save cover")),
      thrownErrorMessage(squashAtomCommandFailure(result), m) ?? m(msg("An error occurred.")),
    );
  };

  return (
    <AssistantCoverEditor
      key={threadRef.threadId}
      name={thread.title}
      cover={resolveAssistantCover(thread)}
      saving={saving}
      onCancel={onDone}
      onSave={(cover) => void handleSave(cover)}
    />
  );
}

/** The inspector's Assistant pane. Callers key it by thread, which resets the open editor. */
export function AssistantDetailsInspector(props: AssistantDetailsInspectorProps) {
  const { environmentId, threadId, renderCoverEditor } = props;
  const gt = useGT();
  const insets = useSafeAreaInsets();
  const threadRef = { environmentId, threadId };
  const thread = useQuietThreadShell(threadRef);
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const capabilities = useEnvironmentServerConfig(environmentId)?.environment.capabilities;
  const effectiveCoverEditor =
    renderCoverEditor ??
    (canOperate && canEditAssistantCover(capabilities)
      ? (editorProps: AssistantCoverEditorProps) => <DefaultAssistantCoverEditor {...editorProps} />
      : undefined);
  const canShowEditor =
    effectiveCoverEditor !== undefined && thread !== null && isAssistantThread(thread);
  const [editorState, setEditorState] = useState({ open: false, session: 0 });
  if (editorState.open && !canShowEditor) {
    setEditorState({ open: false, session: editorState.session });
  }
  const activeSession = editorState.session;
  const openEditor = () => setEditorState((prev) => ({ open: true, session: prev.session + 1 }));
  const closeEditorForSession = (session: number) =>
    setEditorState((prev) => (prev.session === session ? { ...prev, open: false } : prev));
  const editor = editorState.open && canShowEditor ? effectiveCoverEditor : undefined;
  const closeCurrent = () => closeEditorForSession(activeSession);

  return (
    <SheetPane surface="screen">
      <AppBar
        title={
          editor ? gt`Edit cover` : gt({ context: "badge, a persistent assistant" })`Assistant`
        }
        onBack={editor ? closeCurrent : undefined}
      />
      <ScreenContent insetHorizontal>
        <NativeScrollView
          nestedScrollEnabled
          className="flex-1 bg-screen"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            ...groupedListInsets(true),
            gap: 24,
            paddingTop: 16,
            paddingBottom: Math.max(insets.bottom, 18) + 18,
          }}
        >
          {editor ? (
            <View key={activeSession}>{editor({ threadRef, onDone: closeCurrent })}</View>
          ) : thread ? (
            <AssistantDetails
              {...props}
              thread={thread}
              onEditCover={canShowEditor ? openEditor : undefined}
            />
          ) : null}
        </NativeScrollView>
      </ScreenContent>
    </SheetPane>
  );
}

function AssistantDetails(
  props: AssistantDetailsInspectorProps & {
    readonly thread: EnvironmentThreadShell;
    readonly onEditCover: (() => void) | undefined;
  },
) {
  const { environmentId, threadId, thread } = props;
  const gt = useGT();
  const m = useMessages();
  const threadRef = { environmentId, threadId };
  const { renameThread } = useThreadListActions();
  const canRename = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const showCodingTools = useShowCodingTools(thread);
  const setShowCodingTools = useSetShowCodingTools();
  const project = useProject(scopeProjectRef(environmentId, thread.projectId));
  const hasTasks = useThreadHasSubagents(threadRef);
  const running = thread.runningSubagentCount ?? 0;

  const instanceId = thread.runtime?.providerInstanceId ?? thread.modelSelection.instanceId;
  const provider = useEnvironmentServerConfig(environmentId)?.providers.find(
    (entry) => entry.instanceId === instanceId,
  );
  const { modelLabel } = resolveSubagentMetadata(
    { model: thread.modelSelection.model, provider },
    m,
  );
  const avatar: AssistantAvatarProps = { threadRef, size: "panel" };
  const folder = thread.worktreePath ?? project?.workspaceRoot;

  return (
    <>
      <View className="items-center gap-3">
        {props.renderAvatar ? props.renderAvatar(avatar) : <AssistantAvatar {...avatar} />}
        <Text
          accessibilityRole="header"
          textRole="title"
          className="px-4 text-center font-t3-bold text-foreground"
        >
          {thread.title}
        </Text>
        <View className="flex-row flex-wrap justify-center gap-2">
          {canRename ? (
            <Button
              size="compact"
              icon="pencil"
              label={gt({ context: "verb, thread action" })`Rename`}
              onPress={() => renameThread(thread)}
            />
          ) : null}
          <Button
            size="compact"
            icon="paintbrush"
            label={gt`Edit cover`}
            disabled={props.onEditCover === undefined}
            onPress={() => props.onEditCover?.()}
          />
        </View>
      </View>
      <ListSection title={gt`Provider and model`}>
        <ListRowLayout
          leading={
            provider ? (
              <ProviderIcon provider={provider.driver} iconUrl={provider.iconUrl} size={22} />
            ) : undefined
          }
          label={modelLabel}
          detail={provider ? resolveProviderInstanceDisplayName(provider) : undefined}
        />
      </ListSection>
      <ListSection
        title={gt`Tasks`}
        footer={
          hasTasks ? undefined : gt`No tasks yet. Work this assistant hands off shows up here.`
        }
      >
        {hasTasks ? (
          <ListRow
            icon="person.2"
            label={
              running > 0
                ? gt`${plural(
                    { count: running },
                    {
                      one: part`${{ count: running }} task running`,
                      other: part`${{ count: running }} tasks running`,
                    },
                  )}`
                : gt`View tasks`
            }
            onPress={props.onOpenTasks}
          />
        ) : null}
      </ListSection>
      <ListSection title={gt`Workspace`} separated>
        {project && folder && props.onOpenFiles ? (
          <ListRow
            icon="folder"
            label={gt`Files in ${{ project: project.title }}`}
            description={folder}
            onPress={props.onOpenFiles}
          />
        ) : null}
        <ListToggleRow
          icon="chevron.left.forwardslash.chevron.right"
          label={gt`Show coding tools`}
          description={gt`Changes, terminal and pull requests in this chat.`}
          value={showCodingTools}
          onValueChange={(show) => setShowCodingTools(thread, show)}
        />
      </ListSection>
    </>
  );
}
