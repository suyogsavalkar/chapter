import {
  ASSISTANT_BRAIN_FILE_DESCRIPTIONS,
  ASSISTANT_BRAIN_FILE_LABELS,
  ASSISTANT_BRAIN_FILES,
  type AssistantBrainDraft,
  type AssistantBrainFileName,
  assistantBrainWriteInput,
  isAssistantBrainConflict,
} from "@t3tools/client-runtime/assistant-brain";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  executeAtomQuery,
  isAtomCommandInterrupted,
  isAtomCommandOutcomeUnknown,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ProjectReadFileResult } from "@t3tools/contracts/project";
import { T, useGT, useMessages } from "gt-react";
import { useState } from "react";

import {
  assistantBrainDraftKey,
  discardAssistantBrainDraft,
  editAssistantBrainDraft,
  finishAssistantBrainSave,
  isAssistantBrainDraftUnsaved,
  startAssistantBrainSave,
  useAssistantBrainDraftStore,
} from "~/assistantBrainDraftStore";
import { requestConfirmDialog } from "~/confirmDialog";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { useEnvironmentQuery } from "~/state/query";

import { Button } from "../ui/button";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { AssistantBrainFolderNote } from "./AssistantBrainSection";
import { AssistantEditorFrame } from "./assistantDetailsLayout";
import { assistantBrainFileAtom, useAssistantBrainFolder } from "./useAssistantBrainFolder";

interface AssistantBrainFileEditorProps {
  readonly threadRef: ScopedThreadRef;
  readonly file: AssistantBrainFileName;
  readonly active: boolean;
  readonly onSetAside: () => void;
  /** Closes the editor. */
  readonly onDone: () => void;
}

/** One brain file in place of the details. A file the folder lacks can be created here. */
export function AssistantBrainFileEditor(props: AssistantBrainFileEditorProps) {
  const { file } = props;
  const { environmentId } = props.threadRef;
  const folder = useAssistantBrainFolder(props.threadRef);
  const { cwd, projectId, readAccess } = folder;
  const query = useEnvironmentQuery(
    cwd !== null && readAccess.canReadFiles
      ? assistantBrainFileAtom(environmentId, cwd, file)
      : null,
  );
  const draftKey =
    cwd === null || projectId === null
      ? null
      : assistantBrainDraftKey({ environmentId, projectId, folder: cwd, file });
  const draft = useAssistantBrainDraftStore(({ drafts }) =>
    draftKey === null ? undefined : drafts[draftKey],
  );
  const isMissing = query.data?.exists === false;

  if (
    cwd !== null &&
    draftKey !== null &&
    (draft !== undefined || (query.data !== null && !isMissing))
  ) {
    return (
      <BrainFileForm
        key={draftKey}
        {...props}
        cwd={cwd}
        draftKey={draftKey}
        draft={draft}
        onDisk={query.data}
        isReading={query.isPending}
        canEdit={folder.canEdit}
        writeFile={folder.writeFile}
      />
    );
  }

  const error =
    query.error ??
    (readAccess.canReadFiles || readAccess.isPending
      ? null
      : (readAccess.error ?? <T>This connection cannot read host files.</T>));
  return (
    <AssistantEditorFrame active={props.active} onBack={props.onDone} onSetAside={props.onSetAside}>
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 pb-6">
        <BrainFileHeading file={file} />
        {isMissing && !query.isPending ? (
          <>
            <p className="text-sm text-muted-foreground">
              <T>This assistant does not have this file yet.</T>
            </p>
            {folder.canInitialize ? (
              <>
                <AssistantBrainFolderNote cwd={cwd} />
                <div>
                  <Button
                    size="sm"
                    disabled={folder.initializing}
                    onClick={() => void folder.initialize()}
                  >
                    <T>Initialize brain</T>
                  </Button>
                </div>
              </>
            ) : null}
          </>
        ) : error !== null ? (
          <>
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
            <div>
              <Button size="sm" variant="outline" onClick={query.refresh}>
                <T>Try again</T>
              </Button>
            </div>
          </>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            <T>Loading…</T>
          </p>
        )}
      </div>
    </AssistantEditorFrame>
  );
}

function BrainFileHeading(props: { readonly file: AssistantBrainFileName }) {
  const m = useMessages();
  const { key } = ASSISTANT_BRAIN_FILES.find(({ name }) => name === props.file)!;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-w-0 items-baseline justify-between gap-2">
        <h2 className="min-w-0 truncate text-sm font-semibold text-foreground">
          {m(ASSISTANT_BRAIN_FILE_LABELS[key])}
        </h2>
        <span className="shrink-0 font-mono text-xs text-muted-foreground">{props.file}</span>
      </div>
      <p className="text-xs text-pretty text-muted-foreground">
        {m(ASSISTANT_BRAIN_FILE_DESCRIPTIONS[key])}
      </p>
    </div>
  );
}

function BrainFileForm(
  props: AssistantBrainFileEditorProps & {
    readonly cwd: string;
    readonly draftKey: string;
    readonly draft: AssistantBrainDraft | undefined;
    /** Null while a draft is shown before its file could be read. */
    readonly onDisk: ProjectReadFileResult | null;
    readonly isReading: boolean;
    readonly canEdit: boolean;
    readonly writeFile: ReturnType<typeof useAssistantBrainFolder>["writeFile"];
  },
) {
  const { cwd, file, draftKey, draft, onDisk } = props;
  const { environmentId } = props.threadRef;
  const gt = useGT();
  const m = useMessages();
  const saving = useAssistantBrainDraftStore((state) => state.saving[draftKey] === true);
  const [reloading, setReloading] = useState(false);
  const [changedOnDisk, setChangedOnDisk] = useState(false);
  const busy = saving || reloading;
  const contents = onDisk?.contents ?? "";
  const canEdit = props.canEdit && onDisk?.truncated !== true && onDisk?.readOnly !== true;
  const dirty = isAssistantBrainDraftUnsaved(draft);

  const close = () => {
    discardAssistantBrainDraft(draftKey);
    props.onDone();
  };

  const save = async (overwrite: boolean) => {
    if (busy || !canEdit || draft === undefined) return;
    startAssistantBrainSave(draftKey);
    const result = await props.writeFile({
      environmentId,
      input: { cwd, ...assistantBrainWriteInput(file, draft, overwrite) },
    });
    if (result._tag === "Success") {
      appAtomRegistry.refresh(assistantBrainFileAtom(environmentId, cwd, file));
      finishAssistantBrainSave(draftKey, "saved");
      toastManager.add({ type: "success", title: gt`Saved ${{ file }}` });
      props.onDone();
      return;
    }
    // Without an answer the save may have arrived, and must not look like somebody else's change.
    const unanswered = isAtomCommandInterrupted(result) || isAtomCommandOutcomeUnknown(result);
    finishAssistantBrainSave(draftKey, unanswered ? "unconfirmed" : "refused");
    if (isAtomCommandInterrupted(result)) return;
    const error = squashAtomCommandFailure(result);
    if (isAssistantBrainConflict(error)) {
      appAtomRegistry.refresh(assistantBrainFileAtom(environmentId, cwd, file));
      setChangedOnDisk(true);
      return;
    }
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title: gt`Could not save ${{ file }}`,
        description: thrownErrorMessage(error, m) ?? gt`An error occurred.`,
      }),
    );
  };

  const reload = async () => {
    setReloading(true);
    const result = await executeAtomQuery(
      appAtomRegistry,
      assistantBrainFileAtom(environmentId, cwd, file),
      { reportFailure: false, refresh: true },
    );
    setReloading(false);
    if (result._tag === "Success") {
      setChangedOnDisk(false);
      discardAssistantBrainDraft(draftKey);
    } else if (!isAtomCommandInterrupted(result)) {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not load ${{ file }}`,
          description:
            thrownErrorMessage(squashAtomCommandFailure(result), m) ?? gt`An error occurred.`,
        }),
      );
    }
  };

  const goBack = async () => {
    if (
      dirty &&
      (await requestConfirmDialog(gt`Discard your changes to ${{ file }}?`, {
        variant: "destructive",
      })) !== true
    )
      return;
    close();
  };

  return (
    <AssistantEditorFrame
      active={props.active}
      backDisabled={busy}
      onBack={() => void goBack()}
      onSetAside={props.onSetAside}
    >
      <form
        className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col gap-3 px-4 pb-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (dirty && !changedOnDisk) void save(false);
        }}
      >
        <BrainFileHeading file={file} />
        <textarea
          aria-label={gt`Contents of ${{ file }}`}
          className="min-h-32 w-full flex-1 resize-none rounded-lg border border-input bg-background p-3 font-mono text-xs leading-5 text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/24 focus-visible:ring-inset dark:bg-input/32"
          spellCheck={false}
          // Until the read settles, this can be an older text that an edit must not start from.
          readOnly={!canEdit || busy || (draft === undefined && props.isReading)}
          value={draft?.text ?? contents}
          onChange={(event) =>
            editAssistantBrainDraft(draftKey, event.currentTarget.value, contents)
          }
        />
        {changedOnDisk ? (
          <div role="alert" className="flex flex-col gap-2 text-xs text-muted-foreground">
            <T>This file changed while you were editing. Which version do you want to keep?</T>
            <div className="flex flex-wrap gap-2">
              <Button size="xs" variant="outline" disabled={busy} onClick={() => void reload()}>
                <T>Load the new version</T>
              </Button>
              <Button
                size="xs"
                variant="outline"
                disabled={busy || !canEdit}
                onClick={() => void save(true)}
              >
                <T>Replace it with mine</T>
              </Button>
            </div>
          </div>
        ) : null}
        {canEdit || dirty ? (
          <div className="flex items-center gap-2">
            <p role="status" className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {dirty ? <T>Unsaved changes</T> : null}
            </p>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={close}>
              <T>Cancel</T>
            </Button>
            <Button type="submit" size="sm" disabled={!canEdit || !dirty || busy || changedOnDisk}>
              <T context="save a file">Save</T>
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {onDisk?.truncated === true ? (
              <T>This file is too large to edit here.</T>
            ) : (
              <T>You can read this file but not change it.</T>
            )}
          </p>
        )}
      </form>
    </AssistantEditorFrame>
  );
}
