import {
  canEditAssistantCover,
  resolveAssistantCover,
} from "@t3tools/client-runtime/assistant-cover";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { isAssistantThread } from "@t3tools/contracts/orchestrationV2";
import { msg, useGT, useMessages } from "gt-react-native";
import { StackActions, useNavigation } from "@react-navigation/native";
import { type ReactNode, use, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AssistantAvatar, type AssistantAvatarProps } from "../../components/AssistantAvatar";
import { ComposerModelControl } from "../../components/ComposerModelControl";
import { AppBar } from "../../components/ui/AppBar";
import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import * as Dialog from "../../components/ui/Dialog";
import { groupedListInsets } from "../../components/ui/listMetrics";
import { ListRow } from "../../components/ui/ListRow";
import { ListSection } from "../../components/ui/ListSection";
import { ListToggleRow } from "../../components/ui/ListToggleRow";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { SheetPane } from "../../components/ui/SheetPane";
import { buildModelOptions, serverConfigForCwd } from "../../lib/modelOptions";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { NativeScrollView } from "../../native/NativeScrollViewMarker";
import { useSetShowCodingTools, useShowCodingTools } from "../../state/assistant-coding-tools";
import {
  useEnvironmentServerConfig,
  useProject,
  useQuietThreadShell,
  useThreadReportedModelSelection,
} from "../../state/entities";
import { useEnvironmentScope } from "../../state/session";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useComposerDraftSettings } from "../../state/use-composer-drafts";
import { AssistantCoverEditor } from "../assistants/AssistantCoverEditor";
import { InspectorSheetContext } from "../layout/workspace-inspector-sheet";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import type { ExistingThreadSettingsRouteParams } from "./ThreadSettingsSheet";

export interface AssistantCoverEditorProps {
  readonly threadRef: ScopedThreadRef;
  /** Returns to the details. */
  readonly onDone: () => void;
}

interface AssistantDetailsInspectorProps {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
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
  const threadRef = { environmentId, threadId };
  const showCodingTools = useShowCodingTools(thread);
  const setShowCodingTools = useSetShowCodingTools();
  const project = useProject(scopeProjectRef(environmentId, thread.projectId));
  const avatar: AssistantAvatarProps = { threadRef, size: "panel" };
  const folder = thread.worktreePath ?? project?.workspaceRoot ?? null;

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
        <Button
          size="compact"
          icon="paintpalette"
          label={gt`Edit cover`}
          disabled={props.onEditCover === undefined}
          onPress={() => props.onEditCover?.()}
        />
      </View>
      <ListSection title={gt`Provider and model`}>
        <AssistantModelRow thread={thread} cwd={folder} showCodingTools={showCodingTools} />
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
          oneLine
          oneLineLabel
          value={showCodingTools}
          onValueChange={(show) => setShowCodingTools(thread, show)}
        />
      </ListSection>
    </>
  );
}

/** The composer's model control, opening the same settings sheet the composer opens. */
function AssistantModelRow(props: {
  readonly thread: EnvironmentThreadShell;
  readonly cwd: string | null;
  readonly showCodingTools: boolean;
}) {
  const { thread } = props;
  const { environmentId, id: threadId } = thread;
  const navigation = useNavigation();
  const closeInspectorSheet = use(InspectorSheetContext);
  const cardColor = useAppearancePreferences().themeVariables["--color-grouped-card"];
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const serverConfig = serverConfigForCwd(useEnvironmentServerConfig(environmentId), props.cwd);
  const reportedSelection = useThreadReportedModelSelection({ environmentId, threadId });
  const draftKey = scopedThreadKey(environmentId, threadId);
  // A pick on another provider waits in the draft until the next message.
  const selection = useComposerDraftSettings(draftKey).modelSelection ?? thread.modelSelection;
  const modelOption =
    buildModelOptions(serverConfig, selection, selection.instanceId, thread.projectId).find(
      (option) =>
        option.selection.instanceId === selection.instanceId &&
        option.selection.model === selection.model,
    ) ?? null;
  const openSettings = () => {
    const present = () =>
      navigation.dispatch(
        StackActions.push("ThreadSettingsSheet", {
          environmentId,
          threadId,
          draftKey,
        } satisfies ExistingThreadSettingsRouteParams),
      );
    if (closeInspectorSheet === null) present();
    else closeInspectorSheet(present);
  };
  return (
    <View className="min-h-14 flex-row items-center px-2">
      <ComposerModelControl
        size="large"
        modelOption={modelOption}
        selection={selection}
        provider={
          serverConfig?.providers.find((entry) => entry.instanceId === selection.instanceId)?.driver
        }
        reportedSelection={reportedSelection}
        showCodingOptions={props.showCodingTools}
        prompt=""
        surfaceColor={cardColor}
        disabled={!canOperate}
        onPress={openSettings}
      />
    </View>
  );
}
