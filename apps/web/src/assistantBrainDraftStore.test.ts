import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { beforeEach, expect, it } from "vite-plus/test";

import {
  assistantBrainDraftKey,
  editAssistantBrainDraft,
  finishAssistantBrainSave,
  isAssistantBrainDraftUnsaved,
  startAssistantBrainSave,
  useAssistantBrainDraftStore,
} from "./assistantBrainDraftStore";

const target = {
  environmentId: EnvironmentId.make("env-1"),
  projectId: ProjectId.make("assistant:maya"),
  folder: "/assistants/maya",
  file: "TASTE.md",
} as const;
const key = assistantBrainDraftKey(target);
const draft = () => useAssistantBrainDraftStore.getState().drafts[key];

beforeEach(() => useAssistantBrainDraftStore.setState({ drafts: {}, saving: {} }));

it("keeps the text an edit started from when the file changes under it", () => {
  editAssistantBrainDraft(key, "Old, edited", "Old");
  editAssistantBrainDraft(key, "Old, edited more", "Written by the assistant");
  expect(draft()).toEqual({ base: "Old", text: "Old, edited more" });

  // Back at the start, dropping the draft would swap in the other text while the user types.
  editAssistantBrainDraft(key, "Old", "Written by the assistant");
  expect(draft()).toEqual({ base: "Old", text: "Old" });
  editAssistantBrainDraft(key, "Old", "Old");
  expect(draft()).toBeUndefined();
});

it("drops a draft only once its save is confirmed", () => {
  editAssistantBrainDraft(key, "New", "Old");
  startAssistantBrainSave(key);
  finishAssistantBrainSave(key, "refused");
  expect(draft()).toEqual({ base: "Old", text: "New" });

  finishAssistantBrainSave(key, "unconfirmed");
  // The lost save may be on disk, so the old text is a change too.
  editAssistantBrainDraft(key, "Old", "Old");
  expect(draft()).toEqual({ base: "Old", text: "Old", unconfirmed: ["New"] });
  expect(isAssistantBrainDraftUnsaved(draft())).toBe(true);

  finishAssistantBrainSave(key, "saved");
  expect(useAssistantBrainDraftStore.getState()).toEqual({ drafts: {}, saving: {} });
});
