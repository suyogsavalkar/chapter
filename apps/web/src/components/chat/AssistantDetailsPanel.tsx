import {
  type AssistantBrainFileName,
  canUseAssistantBrain,
} from "@t3tools/client-runtime/assistant-brain";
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
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { isAssistantThread } from "@t3tools/contracts/orchestrationV2";
import { useAtomValue } from "@effect/atom-react";
import { msg, T, useMessages, Var } from "gt-react";
import { ChevronRightIcon, FolderIcon, PaletteIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

import { setShowCodingTools, useShowCodingTools } from "~/assistantCodingToolsStore";
import { useRightPanelStore } from "~/rightPanelStore";
import { useProject, useQuietThreadShell } from "~/state/entities";
import { serverEnvironment } from "~/state/server";
import { useEnvironmentScope } from "~/state/session";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { textDirection } from "~/textDirection";

import { AssistantAvatar, type AssistantAvatarProps } from "../AssistantAvatar";
import { AssistantCoverEditor } from "../assistant/AssistantCoverEditor";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { Switch } from "../ui/switch";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { AssistantModelPicker } from "./AssistantModelPicker";
import { AssistantBrainFileEditor } from "./AssistantBrainFileEditor";
import { AssistantBrainSection } from "./AssistantBrainSection";
import {
  ASSISTANT_CARD_BUTTON_CLASS,
  ASSISTANT_CARD_CLASS,
  AssistantDetailsSection,
  AssistantEditorFrame,
} from "./assistantDetailsLayout";
import { AssistantHeartbeatSection } from "./AssistantHeartbeatSection";
import { hasAssistantBrainFolder } from "./useAssistantBrainFolder";

type EditorKey = "cover" | AssistantBrainFileName;

export interface AssistantCoverEditorProps {
  readonly threadRef: ScopedThreadRef;
  /** Returns to the details. */
  readonly onDone: () => void;
}

interface AssistantDetailsPanelProps {
  readonly threadRef: ScopedThreadRef;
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
  const shell = useQuietThreadShell(threadRef);
  const updateThreadMetadata = useOrchestrationCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  const [saving, setSaving] = useState(false);

  if (shell === null || !isAssistantThread(shell)) return null;

  const handleSave = async (cover: AssistantCover) => {
    if (saving) return;
    setSaving(true);
    const result = await updateThreadMetadata({
      environmentId: threadRef.environmentId,
      input: { threadId: threadRef.threadId, assistantCover: cover },
    });
    setSaving(false);
    if (result._tag === "Success") {
      onDone();
      return;
    }
    if (isAtomCommandInterrupted(result)) return;
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title: m(msg("Could not save cover")),
        description:
          thrownErrorMessage(squashAtomCommandFailure(result), m) ?? m(msg("An error occurred.")),
      }),
    );
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-6">
      <AssistantCoverEditor
        key={threadRef.threadId}
        name={shell.title}
        cover={resolveAssistantCover(shell)}
        saving={saving}
        onCancel={onDone}
        onSave={(cover) => void handleSave(cover)}
      />
    </div>
  );
}

/** The Assistant tab of the right panel. Callers key it by thread, which resets the open editor. */
export function AssistantDetailsPanel(props: AssistantDetailsPanelProps) {
  const { threadRef, renderCoverEditor } = props;
  const shell = useQuietThreadShell(threadRef);
  const canOperate = useEnvironmentScope(threadRef.environmentId, AuthOrchestrationOperateScope);
  const capabilities = useAtomValue(
    serverEnvironment.configValueAtom(threadRef.environmentId),
    (config) => config?.environment.capabilities,
  );
  const effectiveCoverEditor =
    renderCoverEditor ??
    (canOperate && canEditAssistantCover(capabilities)
      ? (editorProps: AssistantCoverEditorProps) => <DefaultAssistantCoverEditor {...editorProps} />
      : undefined);
  const canShowEditor =
    effectiveCoverEditor !== undefined && shell !== null && isAssistantThread(shell);
  const canShowHeartbeat = canUseAssistantBrain(capabilities);
  const canShowBrain =
    canShowHeartbeat &&
    shell !== null &&
    isAssistantThread(shell) &&
    hasAssistantBrainFolder(shell);
  // Set aside, an editor stays mounted behind the details, so opening the model picker from the
  // composer keeps unsaved work for the next time that editor is opened.
  const [editors, setEditors] = useState<{
    readonly mounted: ReadonlyArray<{ readonly key: EditorKey; readonly session: number }>;
    readonly active: EditorKey | null;
    readonly nextSession: number;
  }>({ mounted: [], active: null, nextSession: 0 });
  const canShow = (key: EditorKey) => (key === "cover" ? canShowEditor : canShowBrain);
  if (editors.mounted.some(({ key }) => !canShow(key))) {
    setEditors({
      ...editors,
      mounted: editors.mounted.filter(({ key }) => canShow(key)),
      active: editors.active !== null && canShow(editors.active) ? editors.active : null,
    });
  }
  const openEditor = (key: EditorKey) =>
    setEditors((prev) =>
      prev.mounted.some((editor) => editor.key === key)
        ? { ...prev, active: key }
        : {
            mounted: [...prev.mounted, { key, session: prev.nextSession }],
            active: key,
            nextSession: prev.nextSession + 1,
          },
    );
  // By session, so a save that answers late cannot close an editor opened since.
  const closeEditor = (key: EditorKey, session: number) =>
    setEditors((prev) =>
      prev.mounted.some((editor) => editor.session === session)
        ? {
            ...prev,
            mounted: prev.mounted.filter((editor) => editor.session !== session),
            active: prev.active === key ? null : prev.active,
          }
        : prev,
    );
  const setAside = () => setEditors((prev) => ({ ...prev, active: null }));
  const isEditing = editors.active !== null && canShow(editors.active);

  return (
    <>
      {editors.mounted.map(({ key, session }) => {
        if (!canShow(key)) return null;
        const close = () => closeEditor(key, session);
        const frame = { active: editors.active === key, onSetAside: setAside };
        if (key !== "cover") {
          return (
            <AssistantBrainFileEditor
              key={session}
              threadRef={threadRef}
              file={key}
              onDone={close}
              {...frame}
            />
          );
        }
        return (
          <AssistantEditorFrame key={session} onBack={close} {...frame}>
            <ScrollArea className="min-h-0 flex-1">
              {effectiveCoverEditor?.({ threadRef, onDone: close })}
            </ScrollArea>
          </AssistantEditorFrame>
        );
      })}
      {isEditing ? null : (
        <AssistantDetails
          threadRef={threadRef}
          renderAvatar={props.renderAvatar}
          onEditCover={canShowEditor ? () => openEditor("cover") : undefined}
          showHeartbeat={canShowHeartbeat}
          onOpenBrainFile={canShowBrain ? openEditor : undefined}
        />
      )}
    </>
  );
}

function AssistantDetails(props: {
  readonly threadRef: ScopedThreadRef;
  readonly renderAvatar: AssistantDetailsPanelProps["renderAvatar"];
  readonly onEditCover: (() => void) | undefined;
  readonly showHeartbeat: boolean;
  /** Left out for an assistant without a brain, such as one that works in a shared project. */
  readonly onOpenBrainFile: ((file: AssistantBrainFileName) => void) | undefined;
}) {
  const { threadRef } = props;
  const shell = useQuietThreadShell(threadRef);
  const project = useProject(
    shell === null ? null : scopeProjectRef(threadRef.environmentId, shell.projectId),
  );
  const showCodingTools = useShowCodingTools(threadRef);
  if (shell === null) return null;
  // The tab outlives the role: the user can turn an assistant back into a thread while it is open.
  if (!isAssistantThread(shell)) {
    return (
      <p className="p-6 text-center text-sm text-muted-foreground">
        <T>This chat is not an assistant.</T>
      </p>
    );
  }
  const avatar: AssistantAvatarProps = { threadRef, size: "panel" };
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-6">
        <div className="flex flex-col items-center gap-3">
          {props.renderAvatar ? props.renderAvatar(avatar) : <AssistantAvatar {...avatar} />}
          <h2
            className="max-w-full min-w-0 text-center text-lg font-semibold wrap-break-word text-foreground"
            dir={textDirection(shell.title)}
          >
            {shell.title}
          </h2>
          <Button
            variant="outline"
            size="xs"
            disabled={props.onEditCover === undefined}
            onClick={props.onEditCover}
          >
            <PaletteIcon />
            <T>Edit cover</T>
          </Button>
        </div>
        <AssistantDetailsSection label={<T>Provider and model</T>}>
          <AssistantModelPicker
            threadRef={threadRef}
            thread={shell}
            project={project}
            showCodingTools={showCodingTools}
          />
        </AssistantDetailsSection>
        {props.showHeartbeat ? (
          <AssistantHeartbeatSection threadRef={threadRef} thread={shell} />
        ) : null}
        {props.onOpenBrainFile ? (
          <AssistantBrainSection threadRef={threadRef} onOpenFile={props.onOpenBrainFile} />
        ) : null}
        <WorkspaceSection
          threadRef={threadRef}
          project={project}
          worktreePath={shell.worktreePath}
          showCodingTools={showCodingTools}
        />
      </div>
    </ScrollArea>
  );
}

function WorkspaceSection(props: {
  readonly threadRef: ScopedThreadRef;
  readonly project: EnvironmentProject | null;
  readonly worktreePath: string | null;
  readonly showCodingTools: boolean;
}) {
  const { threadRef, project, showCodingTools } = props;
  const switchId = useId();
  const folder = props.worktreePath ?? project?.workspaceRoot ?? null;
  return (
    <AssistantDetailsSection label={<T>Workspace</T>}>
      {project && folder ? (
        <button
          type="button"
          className={ASSISTANT_CARD_BUTTON_CLASS}
          onClick={() => useRightPanelStore.getState().open(threadRef, "files")}
        >
          <FolderIcon aria-hidden className="size-4 shrink-0 text-icon-muted" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate" dir={textDirection(project.title)}>
              <T>
                Files in <Var>{project.title}</Var>
              </T>
            </span>
            <span className="truncate text-xs text-muted-foreground" dir="ltr">
              {folder}
            </span>
          </span>
          <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-icon-muted" />
        </button>
      ) : null}
      <div className={ASSISTANT_CARD_CLASS}>
        <label htmlFor={switchId} className="flex min-w-0 flex-1 cursor-pointer flex-col">
          <span className="truncate">
            <T>Show coding tools</T>
          </span>
          <span className="truncate text-xs text-muted-foreground">
            <T>Changes, terminal and pull requests in this chat.</T>
          </span>
        </label>
        <Switch
          id={switchId}
          size="sm"
          checked={showCodingTools}
          onCheckedChange={(checked) => setShowCodingTools(threadRef, checked)}
        />
      </div>
    </AssistantDetailsSection>
  );
}
