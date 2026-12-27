import { useAtomValue } from "@effect/atom-react";
import {
  ASSISTANT_BRAIN_FILE_DESCRIPTIONS,
  ASSISTANT_BRAIN_FILE_LABELS,
  ASSISTANT_BRAIN_FILES,
  type AssistantBrainFileName,
} from "@t3tools/client-runtime/assistant-brain";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import { T, useMessages } from "gt-react";
import {
  BookOpenIcon,
  ChevronRightIcon,
  IdCardIcon,
  NotebookPenIcon,
  PaletteIcon,
} from "lucide-react";

import { appAtomRegistry } from "~/rpc/atomRegistry";

import { Button } from "../ui/button";
import {
  ASSISTANT_CARD_BUTTON_CLASS,
  ASSISTANT_CARD_CLASS,
  AssistantDetailsSection,
} from "./assistantDetailsLayout";
import { assistantBrainFileAtom, useAssistantBrainFolder } from "./useAssistantBrainFolder";

const FILE_ICONS = {
  role: IdCardIcon,
  taste: PaletteIcon,
  playbook: BookOpenIcon,
  journal: NotebookPenIcon,
} as const;

/** The missing files as one string, so the section renders again only when one appears or goes. */
const missingFilesAtom = Atom.family((key: string) => {
  const [environmentId, cwd] = JSON.parse(key) as [string, string];
  return Atom.make((get) =>
    ASSISTANT_BRAIN_FILES.filter(({ name }) => {
      const result = get(assistantBrainFileAtom(EnvironmentId.make(environmentId), cwd, name));
      return AsyncResult.getOrElse(result, () => null)?.exists === false;
    })
      .map(({ name }) => name)
      .join("\n"),
  ).pipe(Atom.withLabel("web-assistant-brain-missing-files"));
});

const NO_MISSING_FILES_ATOM = Atom.make("").pipe(
  Atom.withLabel("web-assistant-brain-missing-files:empty"),
);

export function AssistantBrainSection(props: {
  readonly threadRef: ScopedThreadRef;
  readonly onOpenFile: (file: AssistantBrainFileName) => void;
}) {
  const { environmentId } = props.threadRef;
  const m = useMessages();
  const { cwd, canEdit, readAccess, initializing, initialize } = useAssistantBrainFolder(
    props.threadRef,
  );
  const canRead = readAccess.canReadFiles && cwd !== null;
  const missing = useAtomValue(
    canRead ? missingFilesAtom(JSON.stringify([environmentId, cwd])) : NO_MISSING_FILES_ATOM,
  ).split("\n");
  const firstMissing = ASSISTANT_BRAIN_FILES.find(({ name }) => missing.includes(name));

  const openFile = (file: AssistantBrainFileName) => {
    // The assistant edits these too, so the editor starts from what is on disk now.
    if (cwd !== null) appAtomRegistry.refresh(assistantBrainFileAtom(environmentId, cwd, file));
    props.onOpenFile(file);
  };

  return (
    <AssistantDetailsSection label={<T>Living brain</T>}>
      {ASSISTANT_BRAIN_FILES.map(({ name, key }) => {
        const Icon = FILE_ICONS[key];
        return (
          <button
            key={name}
            type="button"
            className={ASSISTANT_CARD_BUTTON_CLASS}
            disabled={!canRead}
            onClick={() => openFile(name)}
          >
            <Icon aria-hidden className="size-4 shrink-0 text-icon-muted" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">{m(ASSISTANT_BRAIN_FILE_LABELS[key])}</span>
              <span className="text-xs text-pretty text-muted-foreground">
                {missing.includes(name) ? (
                  <T context="an assistant's file that does not exist">Not created yet</T>
                ) : (
                  m(ASSISTANT_BRAIN_FILE_DESCRIPTIONS[key])
                )}
              </span>
            </span>
            <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-icon-muted" />
          </button>
        );
      })}
      {!canRead && !readAccess.isPending ? (
        <p className="text-xs text-muted-foreground">
          {readAccess.error ?? <T>This connection cannot read host files.</T>}
        </p>
      ) : null}
      {firstMissing !== undefined && canEdit ? (
        <div className={ASSISTANT_CARD_CLASS}>
          <AssistantBrainFolderNote cwd={cwd} />
          <Button
            size="xs"
            variant="outline"
            disabled={initializing}
            onClick={() =>
              void initialize().then((ready) => {
                if (ready) openFile(firstMissing.name);
              })
            }
          >
            <T>Initialize brain</T>
          </Button>
        </div>
      ) : null}
    </AssistantDetailsSection>
  );
}

/** Says where the files go, since an assistant can share its folder with a project. */
export function AssistantBrainFolderNote(props: { readonly cwd: string | null }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col text-xs text-muted-foreground">
      <T>Adds the missing files and keeps the ones that are there.</T>
      <span className="wrap-anywhere" dir="ltr">
        {props.cwd}
      </span>
    </span>
  );
}
