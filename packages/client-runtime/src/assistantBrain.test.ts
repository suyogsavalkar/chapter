import { ProjectId, ScheduledTaskId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { ScheduledTaskUpsertInput, type ScheduledTask } from "@t3tools/contracts/scheduledTask";
import { fileContentRevision } from "@t3tools/shared/fileContentRevision";
import * as Schema from "effect/Schema";
import {
  assistantHeartbeatTaskId,
  buildAssistantHeartbeatPrompt,
} from "@t3tools/shared/assistant-brain";
import { describe, expect, it } from "vite-plus/test";

import {
  assistantBrainWriteInput,
  buildAssistantHeartbeatUpsertInput,
  findAssistantHeartbeatTask,
} from "./assistantBrain.ts";

const thread = {
  id: ThreadId.make("maya"),
  projectId: ProjectId.make("assistant:maya"),
  title: "Maya",
  modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "gpt-5" },
  runtimeMode: "auto-accept-edits",
  interactionMode: "default",
} as const;
const task: ScheduledTask = {
  id: assistantHeartbeatTaskId(thread.id),
  title: "Morning work",
  prompt: "Edited by the user",
  enabled: true,
  schedule: { type: "interval", everyMs: 1_800_000 },
  projectId: thread.projectId,
  threadId: thread.id,
  threadMode: "continue",
  sendMode: "auto",
  workspaceStrategy: { type: "root" },
  modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "gpt-4" },
  runtimeMode: "auto-accept-edits",
  interactionMode: "default",
  createdBy: "user",
  creationSource: "mobile",
  createdAt: "2026-12-26T00:00:00.000Z",
  updatedAt: "2026-12-26T00:00:00.000Z",
  nextRunAt: null,
  lastRunAt: null,
  lastRunStatus: "never",
  lastRunError: null,
  runCount: 0,
};
const isUpsertInput = Schema.is(ScheduledTaskUpsertInput);

describe("assistant heartbeat", () => {
  it("finds the thread's heartbeat, a running one first", () => {
    const paused = {
      ...task,
      id: ScheduledTaskId.make("copy"),
      prompt: buildAssistantHeartbeatPrompt({ name: "Maya", role: "General" }),
      enabled: false,
    };
    const other = {
      ...task,
      id: ScheduledTaskId.make("status-checks"),
      title: "Heartbeat: status checks",
    };
    expect(findAssistantHeartbeatTask([other, paused, task], thread.id)).toBe(task);
    expect(findAssistantHeartbeatTask([other, paused], thread.id)).toBe(paused);
    expect(findAssistantHeartbeatTask([other], thread.id)).toBeNull();
  });

  it("starts a heartbeat at the role's pace under the id the server also uses", () => {
    const input = buildAssistantHeartbeatUpsertInput({
      task: null,
      thread,
      role: "Editor",
      schedule: null,
      enabled: true,
      creationSource: "mobile",
    });
    expect(isUpsertInput(input)).toBe(true);
    expect(input).toMatchObject({
      commandId: "assistant-heartbeat:maya",
      title: "Heartbeat: Maya",
      schedule: { type: "interval", everyMs: 3_600_000 },
      threadId: thread.id,
      threadMode: "continue",
      creationSource: "mobile",
    });
  });

  it("changes only when a heartbeat runs, whatever else the user edited", () => {
    const edited: ScheduledTask = {
      ...task,
      threadMode: "fresh_session",
      runtimeMode: "approval-required",
      interactionMode: "plan",
      gateScript: "test -f ready",
    };
    const change = (
      schedule: Parameters<typeof buildAssistantHeartbeatUpsertInput>[0]["schedule"],
      enabled: boolean,
    ) =>
      buildAssistantHeartbeatUpsertInput({
        task: edited,
        thread,
        role: "General",
        schedule,
        enabled,
        creationSource: "web",
      });
    const kept = {
      id: edited.id,
      requireExisting: true,
      title: "Morning work",
      prompt: "Edited by the user",
      threadMode: "fresh_session",
      sendMode: "auto",
      modelSelection: edited.modelSelection,
      runtimeMode: "approval-required",
      interactionMode: "plan",
      workspaceStrategy: edited.workspaceStrategy,
      gateScript: "test -f ready",
    };
    const daily = { type: "fixed_time", timeOfDay: "09:00" } as const;
    expect(isUpsertInput(change(daily, true))).toBe(true);
    expect(change(daily, true)).toMatchObject({ ...kept, enabled: true, schedule: daily });
    expect(change(null, false)).toMatchObject({
      ...kept,
      enabled: false,
      schedule: edited.schedule,
    });
  });
});

describe("assistant brain edits", () => {
  it("replaces only texts the user has seen or sent, unless told to overwrite", () => {
    const draft = { base: "Old", text: "New", unconfirmed: ["Sent"] };
    const { ifRevisions, ...write } = assistantBrainWriteInput("TASTE.md", draft, false);
    expect(ifRevisions).toEqual([fileContentRevision("Old"), fileContentRevision("Sent")]);
    expect(assistantBrainWriteInput("TASTE.md", draft, true)).toEqual(write);
  });
});
