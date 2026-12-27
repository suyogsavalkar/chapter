import {
  type AssistantBrainFileName,
  seedAssistantBrainFiles,
} from "@t3tools/client-runtime/assistant-brain";
import { assistantCoverRole } from "@t3tools/client-runtime/assistant-cover";
import { executeAtomQuery, runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ASSISTANT_BRAIN_POINTER_FILE } from "@t3tools/shared/assistant-brain";
import { fileContentRevision } from "@t3tools/shared/fileContentRevision";
import * as Atom from "effect/reactivity/Atom";

import { appAtomRegistry } from "../../state/atom-registry";
import { projectEnvironment } from "../../state/projects";

/** The folder an assistant works in, which holds its files. */
export interface AssistantFolder {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
}

export interface AssistantBrainFileTarget extends AssistantFolder {
  readonly name: AssistantBrainFileName;
}

interface AssistantBrainDraft {
  /** The text on disk that the edit started from. */
  readonly base: string;
  readonly text: string;
}

const drafts = Atom.family((_key: string) =>
  Atom.make<AssistantBrainDraft | null>(null).pipe(Atom.keepAlive),
);

/** An unsaved edit. It outlives the inspector, which unmounts whenever it is hidden. */
export const assistantBrainDraftAtom = ({ environmentId, cwd, name }: AssistantBrainFileTarget) =>
  drafts(JSON.stringify([environmentId, cwd, name]));

export const assistantBrainFileAtom = ({ environmentId, cwd, name }: AssistantBrainFileTarget) =>
  readFileAtom({ environmentId, cwd }, name);

const readFileAtom = ({ environmentId, cwd }: AssistantFolder, relativePath: string) =>
  projectEnvironment.readFile({ environmentId, input: { cwd, relativePath, allowMissing: true } });

const writeFile = (
  { environmentId, cwd }: AssistantFolder,
  file: {
    readonly relativePath: string;
    readonly contents: string;
    readonly ifRevisions?: ReadonlyArray<string>;
  },
) =>
  runAtomCommand(
    appAtomRegistry,
    projectEnvironment.writeFile,
    { environmentId, input: { cwd, ...file } },
    { reportFailure: false },
  );

/**
 * Saves an edit. The assistant writes to these files too, so unless `overwrite` is set the save
 * fails with `changed_on_disk` when the file is no longer what the edit started from.
 */
export async function saveAssistantBrainFile(
  target: AssistantBrainFileTarget,
  draft: AssistantBrainDraft,
  overwrite: boolean,
) {
  const result = await writeFile(target, {
    relativePath: target.name,
    contents: draft.text,
    ...(!overwrite && { ifRevisions: [fileContentRevision(draft.base)] }),
  });
  const draftAtom = assistantBrainDraftAtom(target);
  if (result._tag === "Success" && appAtomRegistry.get(draftAtom) === draft) {
    appAtomRegistry.set(draftAtom, null);
  }
  return result;
}

/**
 * Gives an assistant from before these files the ones it is missing. Files that exist are kept.
 * Returns the first failure, or null once every file is there.
 */
export async function initializeAssistantBrain(folder: AssistantFolder, name: string) {
  const { [ASSISTANT_BRAIN_POINTER_FILE]: pointer, ...brain } = seedAssistantBrainFiles({
    name,
    role: assistantCoverRole(name),
  });
  // The pointers go first: a brain file that is still missing offers this again, they do not.
  const files = {
    [ASSISTANT_BRAIN_POINTER_FILE]: pointer,
    "CLAUDE.md": `@${ASSISTANT_BRAIN_POINTER_FILE}\n`,
    ...brain,
  };
  for (const [relativePath, contents] of Object.entries(files)) {
    const current = await executeAtomQuery(appAtomRegistry, readFileAtom(folder, relativePath), {
      refresh: true,
      reportFailure: false,
    });
    if (current._tag === "Failure") return current;
    if (current.value.exists !== false) continue;
    const written = await writeFile(folder, { relativePath, contents });
    if (written._tag === "Failure") return written;
  }
  return null;
}
