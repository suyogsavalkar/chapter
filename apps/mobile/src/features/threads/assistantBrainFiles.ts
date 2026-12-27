import {
  type AssistantBrainDraft,
  type AssistantBrainFileName,
  assistantBrainWriteInput,
  parseAssistantRoleFromMarkdown,
} from "@t3tools/client-runtime/assistant-brain";
import {
  executeAtomQuery,
  isAtomCommandInterrupted,
  isAtomCommandOutcomeUnknown,
  mapAtomCommandResult,
  runAtomCommand,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ASSISTANT_BRAIN_POINTER_FILE } from "@t3tools/shared/assistant-brain";
import * as Atom from "effect/reactivity/Atom";

import { appAtomRegistry } from "../../state/atom-registry";
import { projectEnvironment } from "../../state/projects";

/** The folder that belongs to one assistant alone, which holds its files. */
export interface AssistantFolder {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
}

export interface AssistantBrainFileTarget extends AssistantFolder {
  readonly name: AssistantBrainFileName;
}

const drafts = Atom.family((_key: string) =>
  Atom.make<AssistantBrainDraft | null>(null).pipe(Atom.keepAlive),
);

/** An unsaved edit. It outlives the inspector, which unmounts whenever it is hidden. */
export const assistantBrainDraftAtom = ({ environmentId, cwd, name }: AssistantBrainFileTarget) =>
  drafts(JSON.stringify([environmentId, cwd, name]));

/** `AGENTS.md` and `CLAUDE.md` are what makes a provider load the other files. */
export const assistantBrainFileAtom = ({
  environmentId,
  cwd,
  name,
}: AssistantFolder & {
  readonly name: AssistantBrainFileName | typeof ASSISTANT_BRAIN_POINTER_FILE | "CLAUDE.md";
}) =>
  projectEnvironment.readFile({
    environmentId,
    input: { cwd, relativePath: name, allowMissing: true },
  });

/** The role `ROLE.md` names now, or null when the file is missing or names none. */
export async function readAssistantRole(folder: AssistantFolder) {
  const file = await executeAtomQuery(
    appAtomRegistry,
    assistantBrainFileAtom({ ...folder, name: "ROLE.md" }),
    { refresh: true, reportFailure: false },
  );
  return mapAtomCommandResult(file, ({ contents }) => parseAssistantRoleFromMarkdown(contents));
}

/** Saves an edit, and drops its draft unless the save failed or the user has typed since. */
export async function saveAssistantBrainFile(
  target: AssistantBrainFileTarget,
  draft: AssistantBrainDraft,
  overwrite: boolean,
) {
  const { environmentId, cwd, name } = target;
  const result = await runAtomCommand(
    appAtomRegistry,
    projectEnvironment.writeFile,
    { environmentId, input: { cwd, ...assistantBrainWriteInput(name, draft, overwrite) } },
    { reportFailure: false },
  );
  const draftAtom = assistantBrainDraftAtom(target);
  if (appAtomRegistry.get(draftAtom) !== draft) return result;
  if (result._tag === "Success") {
    appAtomRegistry.set(draftAtom, null);
  } else if (isAtomCommandInterrupted(result) || isAtomCommandOutcomeUnknown(result)) {
    // It may have arrived, and must not look like somebody else's change on the next try.
    const unconfirmed = new Set(draft.unconfirmed).add(draft.text);
    appAtomRegistry.set(draftAtom, { ...draft, unconfirmed: [...unconfirmed] });
  }
  return result;
}
