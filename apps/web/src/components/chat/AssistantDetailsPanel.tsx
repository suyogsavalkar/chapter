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
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { isAssistantThread } from "@t3tools/contracts/orchestrationV2";
import { useAtomValue } from "@effect/atom-react";
import { msg, part, plural, T, useGT, useMessages, Var } from "gt-react";
import { ArrowLeftIcon, BotIcon, ChevronRightIcon, FolderIcon, PencilIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";

import { setShowCodingTools, useShowCodingTools } from "~/assistantCodingToolsStore";
import { useRenameThread } from "~/hooks/useRenameThread";
import { useRightPanelStore } from "~/rightPanelStore";
import { useProject, useQuietThreadShell, useThreadHasSubagents } from "~/state/entities";
import { providersIgnoringCheckedAtAtom, serverEnvironment } from "~/state/server";
import { useEnvironmentScope } from "~/state/session";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { textDirection } from "~/textDirection";

import { AssistantAvatar, type AssistantAvatarProps } from "../AssistantAvatar";
import { AssistantCoverEditor } from "../assistant/AssistantCoverEditor";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { ScrollArea } from "../ui/scroll-area";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Switch } from "../ui/switch";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import { getTriggerDisplayModelName } from "./providerIconUtils";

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
  const [editorState, setEditorState] = useState({ open: false, session: 0 });
  if (editorState.open && !canShowEditor) {
    setEditorState({ open: false, session: editorState.session });
  }
  const activeSession = editorState.session;
  const openEditor = () => setEditorState((prev) => ({ open: true, session: prev.session + 1 }));
  const closeEditorForSession = (session: number) =>
    setEditorState((prev) => (prev.session === session ? { ...prev, open: false } : prev));

  if (editorState.open && canShowEditor && effectiveCoverEditor) {
    const closeCurrent = () => closeEditorForSession(activeSession);
    return (
      <div key={activeSession} className="flex min-h-0 flex-1 flex-col">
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
    );
  }
  return (
    <AssistantDetails
      threadRef={threadRef}
      renderAvatar={props.renderAvatar}
      onEditCover={canShowEditor ? openEditor : undefined}
    />
  );
}

function AssistantDetails(props: {
  readonly threadRef: ScopedThreadRef;
  readonly renderAvatar: AssistantDetailsPanelProps["renderAvatar"];
  readonly onEditCover: (() => void) | undefined;
}) {
  const { threadRef } = props;
  const shell = useQuietThreadShell(threadRef);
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
          <AssistantName threadRef={threadRef} title={shell.title} />
          <Button
            variant="outline"
            size="xs"
            disabled={props.onEditCover === undefined}
            onClick={props.onEditCover}
          >
            <PencilIcon />
            <T>Edit cover</T>
          </Button>
        </div>
        <ModelSection
          threadRef={threadRef}
          instanceId={shell.runtime?.providerInstanceId ?? shell.modelSelection.instanceId}
          model={shell.modelSelection.model}
        />
        <TasksSection threadRef={threadRef} running={shell.runningSubagentCount ?? 0} />
        <WorkspaceSection
          threadRef={threadRef}
          projectId={shell.projectId}
          worktreePath={shell.worktreePath}
        />
      </div>
    </ScrollArea>
  );
}

function AssistantName(props: { readonly threadRef: ScopedThreadRef; readonly title: string }) {
  const { threadRef, title } = props;
  const gt = useGT();
  const renameThread = useRenameThread();
  const canRename = useEnvironmentScope(threadRef.environmentId, AuthOrchestrationOperateScope);
  // The title the edit started from, so leaving the field untouched cannot undo a rename from
  // another device.
  const [edit, setEdit] = useState<{ original: string; draft: string } | null>(null);
  // Closing the field can blur it, which must not commit a cancelled or already saved name.
  const settledRef = useRef(false);

  const finish = (commit: boolean) => {
    if (settledRef.current) return;
    settledRef.current = true;
    setEdit(null);
    if (commit && edit !== null) void renameThread(threadRef, edit.draft, edit.original);
  };

  if (edit !== null) {
    return (
      <Input
        autoFocus
        aria-label={gt`Assistant name`}
        value={edit.draft}
        onChange={(event) => setEdit({ ...edit, draft: event.target.value })}
        onFocus={(event) => event.target.select()}
        onBlur={() => finish(true)}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
          event.stopPropagation();
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") finish(true);
          else if (event.key === "Escape") finish(false);
        }}
      />
    );
  }
  return (
    <div className="flex max-w-full min-w-0 items-center gap-1">
      <h2
        className="min-w-0 text-center text-lg font-semibold wrap-break-word text-foreground"
        dir={textDirection(title)}
      >
        {title}
      </h2>
      {canRename ? (
        <SharedTooltipTrigger
          render={
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={gt`Rename assistant`}
              onClick={() => {
                settledRef.current = false;
                setEdit({ original: title, draft: title });
              }}
            >
              <PencilIcon />
            </Button>
          }
          label={gt`Rename assistant`}
        />
      ) : null}
    </div>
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

function ModelSection(props: {
  readonly threadRef: ScopedThreadRef;
  readonly instanceId: string;
  readonly model: string;
}) {
  const provider = useAtomValue(
    providersIgnoringCheckedAtAtom(props.threadRef.environmentId),
    (providers) => providers.find((entry) => entry.instanceId === props.instanceId) ?? null,
  );
  const model = provider?.models.find((entry) => entry.slug === props.model);
  const modelLabel = model ? getTriggerDisplayModelName(model, provider?.driver) : props.model;
  const providerLabel = provider ? resolveProviderInstanceDisplayName(provider) : null;
  return (
    <Section label={<T>Provider and model</T>}>
      <div className={CARD_CLASS}>
        {provider && providerLabel ? (
          <ProviderInstanceIcon
            driverKind={provider.driver}
            displayName={providerLabel}
            acpRegistryIconUrl={provider.iconUrl}
            iconClassName="size-4"
          />
        ) : null}
        <span className="min-w-0 flex-1 truncate" dir="ltr">
          {modelLabel}
        </span>
        {providerLabel ? (
          <span className="min-w-0 shrink truncate text-xs text-muted-foreground" dir="auto">
            {providerLabel}
          </span>
        ) : null}
      </div>
    </Section>
  );
}

function TasksSection(props: { readonly threadRef: ScopedThreadRef; readonly running: number }) {
  const { threadRef, running } = props;
  const gt = useGT();
  const hasTasks = useThreadHasSubagents(threadRef) || running > 0;
  return (
    <Section label={<T>Tasks</T>}>
      {hasTasks ? (
        <button
          type="button"
          className={CARD_BUTTON_CLASS}
          onClick={() => useRightPanelStore.getState().open(threadRef, "subagents")}
        >
          <BotIcon aria-hidden className="size-4 shrink-0 text-icon-muted" />
          <span className="min-w-0 flex-1 truncate">
            {running > 0
              ? gt`${plural(
                  { count: running },
                  {
                    one: part`${{ count: running }} task running`,
                    other: part`${{ count: running }} tasks running`,
                  },
                )}`
              : gt`View tasks`}
          </span>
          <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-icon-muted" />
        </button>
      ) : (
        <p className="text-sm text-muted-foreground">
          <T>No tasks yet. Work this assistant hands off shows up here.</T>
        </p>
      )}
    </Section>
  );
}

function WorkspaceSection(props: {
  readonly threadRef: ScopedThreadRef;
  readonly projectId: Parameters<typeof scopeProjectRef>[1];
  readonly worktreePath: string | null;
}) {
  const { threadRef } = props;
  const switchId = useId();
  const project = useProject(scopeProjectRef(threadRef.environmentId, props.projectId));
  const showCodingTools = useShowCodingTools(threadRef);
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
          <T>Show coding tools</T>
          <span className="text-xs text-muted-foreground">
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
