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
import { ArrowLeftIcon, ChevronRightIcon, FolderIcon, PaletteIcon } from "lucide-react";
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
import { onAssistantDetailsRequested } from "./assistantModelPickerTrigger";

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
  // Set aside, the editor stays mounted behind the details, so opening the model picker from the
  // composer keeps an unsaved cover for the next "Edit cover".
  const [editorState, setEditorState] = useState<{
    readonly view: "closed" | "open" | "setAside";
    readonly session: number;
  }>({ view: "closed", session: 0 });
  if (editorState.view !== "closed" && !canShowEditor) {
    setEditorState({ view: "closed", session: editorState.session });
  }
  const activeSession = editorState.session;
  const openEditor = () =>
    setEditorState((prev) => ({
      view: "open",
      session: prev.view === "setAside" ? prev.session : prev.session + 1,
    }));
  const closeEditorForSession = (session: number) =>
    setEditorState((prev) => (prev.session === session ? { ...prev, view: "closed" } : prev));
  const closeCurrent = () => closeEditorForSession(activeSession);
  const editing = editorState.view === "open" && canShowEditor;

  const editor =
    editorState.view !== "closed" && canShowEditor && effectiveCoverEditor ? (
      <div
        key={activeSession}
        ref={
          editing
            ? onAssistantDetailsRequested(() =>
                setEditorState((prev) => ({ ...prev, view: "setAside" })),
              )
            : undefined
        }
        data-assistant-cover-editor={editing || undefined}
        className={editing ? "flex min-h-0 flex-1 flex-col" : "hidden"}
      >
        <div className="flex shrink-0 items-center p-2">
          <Button variant="ghost-muted" size="xs" onClick={closeCurrent}>
            <ArrowLeftIcon />
            <T>Assistant details</T>
          </Button>
        </div>
        <ScrollArea className="min-h-0 flex-1">
          {effectiveCoverEditor({ threadRef, onDone: closeCurrent })}
        </ScrollArea>
      </div>
    ) : null;
  return (
    <>
      {editor}
      {editing ? null : (
        <AssistantDetails
          threadRef={threadRef}
          renderAvatar={props.renderAvatar}
          onEditCover={canShowEditor ? openEditor : undefined}
        />
      )}
    </>
  );
}

function AssistantDetails(props: {
  readonly threadRef: ScopedThreadRef;
  readonly renderAvatar: AssistantDetailsPanelProps["renderAvatar"];
  readonly onEditCover: (() => void) | undefined;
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
        <Section label={<T>Provider and model</T>}>
          <AssistantModelPicker
            threadRef={threadRef}
            thread={shell}
            project={project}
            showCodingTools={showCodingTools}
          />
        </Section>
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

function Section(props: { readonly label: ReactNode; readonly children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-1.5">
      <h3 className="text-xs font-medium text-muted-foreground">{props.label}</h3>
      {props.children}
    </section>
  );
}

const CARD_CLASS =
  "flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-lg border border-border/60 bg-card px-3 py-2 text-left text-sm text-card-foreground";
const CARD_BUTTON_CLASS = `${CARD_CLASS} cursor-pointer outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`;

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
    <Section label={<T>Workspace</T>}>
      {project && folder ? (
        <button
          type="button"
          className={CARD_BUTTON_CLASS}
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
      <div className={CARD_CLASS}>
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
    </Section>
  );
}
