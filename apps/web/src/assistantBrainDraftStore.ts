import type {
  AssistantBrainDraft,
  AssistantBrainFileName,
} from "@t3tools/client-runtime/assistant-brain";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { create } from "zustand";

interface AssistantBrainDraftState {
  readonly drafts: Readonly<Record<string, AssistantBrainDraft | undefined>>;
  /** Kept here, so an editor that is opened again waits for the save the last one started. */
  readonly saving: Readonly<Record<string, boolean | undefined>>;
}

/** Unsaved edits of brain files. They outlive the editor, which goes away with its panel tab. */
export const useAssistantBrainDraftStore = create<AssistantBrainDraftState>()(() => ({
  drafts: {},
  saving: {},
}));

export const assistantBrainDraftKey = (target: {
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly folder: string;
  readonly file: AssistantBrainFileName;
}) => JSON.stringify([target.environmentId, target.projectId, target.folder, target.file]);

/** Whether a draft holds something the file on disk may lack. */
export const isAssistantBrainDraftUnsaved = (draft: AssistantBrainDraft | undefined): boolean =>
  draft !== undefined && (draft.text !== draft.base || (draft.unconfirmed?.length ?? 0) > 0);

/** `current` is the text on disk as shown, which the first change starts from. */
export function editAssistantBrainDraft(key: string, text: string, current: string) {
  useAssistantBrainDraftStore.setState(({ drafts }) => {
    const draft = { base: current, ...drafts[key], text };
    // An edit taken back is no draft, unless dropping it would swap in a newer text mid-typing.
    const undone = draft.base === current && !isAssistantBrainDraftUnsaved(draft);
    return { drafts: { ...drafts, [key]: undone ? undefined : draft } };
  });
}

export function discardAssistantBrainDraft(key: string) {
  useAssistantBrainDraftStore.setState(({ drafts }) => {
    const { [key]: _discarded, ...rest } = drafts;
    return { drafts: rest };
  });
}

export function startAssistantBrainSave(key: string) {
  useAssistantBrainDraftStore.setState(({ saving }) => ({ saving: { ...saving, [key]: true } }));
}

/** `unconfirmed` is a save that got no answer. The draft remembers its text, as it may be on disk. */
export function finishAssistantBrainSave(
  key: string,
  outcome: "saved" | "unconfirmed" | "refused",
) {
  useAssistantBrainDraftStore.setState(({ drafts, saving: { [key]: _done, ...saving } }) => {
    const { [key]: draft, ...rest } = drafts;
    if (outcome === "saved") return { drafts: rest, saving };
    if (outcome === "refused" || draft === undefined) return { saving };
    const unconfirmed = [...(draft.unconfirmed ?? []), draft.text];
    return { drafts: { ...rest, [key]: { ...draft, unconfirmed } }, saving };
  });
}
