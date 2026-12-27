import {
  ASSISTANT_BRAIN_FILE_DESCRIPTIONS,
  ASSISTANT_BRAIN_FILE_LABELS,
  ASSISTANT_BRAIN_FILES,
  type AssistantBrainFileName,
} from "@t3tools/client-runtime/assistant-brain";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  executeAtomQuery,
  isAtomCommandInterrupted,
  isAtomCommandOutcomeUnknown,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { type ProjectReadFileResult, ProjectWriteFileError } from "@t3tools/contracts/project";
import { fileContentRevision } from "@t3tools/shared/fileContentRevision";
import * as Schema from "effect/Schema";
import { T, useGT, useMessages } from "gt-react";
import { useState } from "react";

import { requestConfirmDialog } from "~/confirmDialog";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { useEnvironmentQuery } from "~/state/query";

import { Button } from "../ui/button";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { AssistantBrainFolderNote } from "./AssistantBrainSection";
import { AssistantEditorFrame } from "./assistantDetailsLayout";
import { assistantBrainFileAtom, useAssistantBrainFolder } from "./useAssistantBrainFolder";

const isProjectWriteFileError = Schema.is(ProjectWriteFileError);

interface AssistantBrainFileEditorProps {
  readonly threadRef: ScopedThreadRef;
  readonly file: AssistantBrainFileName;
  readonly active: boolean;
  readonly onSetAside: () => void;
  /** Closes the editor and drops what it holds. */
  readonly onDone: () => void;
}

/** One brain file in place of the details. A file the folder lacks can be created here. */
export function AssistantBrainFileEditor(props: AssistantBrainFileEditorProps) {
  const { file } = props;
  const { environmentId } = props.threadRef;
  const folder = useAssistantBrainFolder(props.threadRef);
  const { cwd, readAccess } = folder;
  const query = useEnvironmentQuery(
    cwd !== null && readAccess.canReadFiles
      ? assistantBrainFileAtom(environmentId, cwd, file)
      : null,
  );
  // The text the edit starts from. A later read must not replace it under the user.
  const [loaded, setLoaded] = useState<ProjectReadFileResult | null>(null);
  const [reloads, setReloads] = useState(0);
  const answer = query.isSuccess && !query.isPending ? query.data : null;
  if (loaded === null && answer !== null && answer.exists !== false) setLoaded(answer);

  if (loaded !== null && cwd !== null) {
    return (
      <BrainFileForm
        key={reloads}
        {...props}
        cwd={cwd}
        loaded={loaded}
        canEdit={folder.canEdit}
        writeFile={folder.writeFile}
        onReload={(latest) => {
          // A deleted file goes back to the offer to create it.
          setLoaded(latest.exists === false ? null : latest);
          setReloads((count) => count + 1);
        }}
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
        {answer?.exists === false ? (
          <>
            <p className="text-sm text-muted-foreground">
              <T>This assistant does not have this file yet.</T>
            </p>
            {folder.canEdit ? (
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
    readonly loaded: ProjectReadFileResult;
    readonly canEdit: boolean;
    readonly writeFile: ReturnType<typeof useAssistantBrainFolder>["writeFile"];
    /** Starts over from the text that is on disk now. */
    readonly onReload: (latest: ProjectReadFileResult) => void;
  },
) {
  const { cwd, file, loaded, onDone } = props;
  const { environmentId } = props.threadRef;
  const gt = useGT();
  const m = useMessages();
  const [draft, setDraft] = useState(loaded.contents);
  // The texts on disk that a save may replace.
  const [replaces, setReplaces] = useState<ReadonlyArray<string>>(() => [
    fileContentRevision(loaded.contents),
  ]);
  const [busy, setBusy] = useState(false);
  const [changedOnDisk, setChangedOnDisk] = useState(false);
  const canEdit = props.canEdit && !loaded.truncated && loaded.readOnly !== true;
  const dirty = draft !== loaded.contents;

  const save = async (overwrite: boolean) => {
    if (busy || !canEdit) return;
    setBusy(true);
    const result = await props.writeFile({
      environmentId,
      input: {
        cwd,
        relativePath: file,
        contents: draft,
        ...(overwrite ? {} : { ifRevisions: replaces }),
      },
    });
    setBusy(false);
    if (result._tag === "Success") {
      appAtomRegistry.refresh(assistantBrainFileAtom(environmentId, cwd, file));
      toastManager.add({ type: "success", title: gt`Saved ${{ file }}` });
      onDone();
      return;
    }
    if (isAtomCommandInterrupted(result) || isAtomCommandOutcomeUnknown(result)) {
      // The save may have arrived, and must not look like somebody else's change on the next try.
      setReplaces((current) => [...current, fileContentRevision(draft)]);
    }
    if (isAtomCommandInterrupted(result)) return;
    const error = squashAtomCommandFailure(result);
    if (isProjectWriteFileError(error) && error.failure === "changed_on_disk") {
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
    setBusy(true);
    const result = await executeAtomQuery(
      appAtomRegistry,
      assistantBrainFileAtom(environmentId, cwd, file),
      { reportFailure: false, refresh: true },
    );
    setBusy(false);
    if (result._tag === "Success") {
      props.onReload(result.value);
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
    onDone();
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
          readOnly={!canEdit || busy}
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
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
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onDone}>
              <T>Cancel</T>
            </Button>
            <Button type="submit" size="sm" disabled={!canEdit || !dirty || busy || changedOnDisk}>
              <T context="save a file">Save</T>
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {loaded.truncated ? (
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
