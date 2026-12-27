import { ProjectId, ScheduledTaskId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { ScheduledTaskUpsertInput, type ScheduledTask } from "@t3tools/contracts/scheduledTask";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import {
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
  id: ScheduledTaskId.make("heartbeat"),
  title: "Heartbeat: Maya",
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
    const paused = { ...task, id: ScheduledTaskId.make("paused"), enabled: false };
    const other = { ...task, threadId: ThreadId.make("leo") };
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

  it("changes or stops a heartbeat without undoing the user's edits", () => {
    const change = (
      schedule: Parameters<typeof buildAssistantHeartbeatUpsertInput>[0]["schedule"],
      enabled: boolean,
    ) =>
      buildAssistantHeartbeatUpsertInput({
        task,
        thread,
        role: "General",
        schedule,
        enabled,
        creationSource: "web",
      });
    const daily = { type: "fixed_time", timeOfDay: "09:00" } as const;
    expect(isUpsertInput(change(daily, true))).toBe(true);
    expect(change(daily, true)).toMatchObject({
      id: task.id,
      requireExisting: true,
      prompt: "Edited by the user",
      schedule: daily,
      modelSelection: thread.modelSelection,
    });
    // Omitted, so the server keeps the stored mode.
    expect(change(daily, true).sendMode).toBeUndefined();
    expect(change(null, false)).toMatchObject({ enabled: false, schedule: task.schedule });
  });
});
