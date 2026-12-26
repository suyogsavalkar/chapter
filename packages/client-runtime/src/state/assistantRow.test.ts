import { describe, expect, it } from "vite-plus/test";
import * as DateTime from "effect/DateTime";
import { ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ThreadShell } from "@t3tools/contracts/orchestrationV2";

import { assistantRowSummary, deriveAssistantRowTasks } from "./assistantRow.ts";
import { v2ThreadShell } from "./orchestrationV2TestFixtures.ts";

const assistantId = ThreadId.make("assistant");

function task(
  id: string,
  minute: number,
  overrides: Partial<OrchestrationV2ThreadShell> = {},
): OrchestrationV2ThreadShell {
  return {
    ...v2ThreadShell,
    id: ThreadId.make(id),
    title: `Subagent: ${id}`,
    lineage: {
      parentThreadId: assistantId,
      relationshipToParent: "subagent",
      rootThreadId: assistantId,
    },
    status: "completed",
    createdAt: DateTime.makeUnsafe(minute * 60_000),
    ...overrides,
  };
}

describe("deriveAssistantRowTasks", () => {
  it("lists working tasks before newer finished ones", () => {
    const row = deriveAssistantRowTasks(assistantId, [
      task("oldest", 1),
      task("running", 2, { status: "running" }),
      task("failed", 3, { status: "failed" }),
      task("stopped", 4, { status: "interrupted" }),
      task("newest", 5),
    ]);

    expect(row.tasks.map(({ title, state }) => [title, state])).toEqual([
      ["running", "working"],
      ["newest", "done"],
      ["stopped", "stopped"],
      ["failed", "failed"],
    ]);
    expect(row.working).toBe(1);
  });

  it("keeps a finished run's task open while it waits on background work", () => {
    const work = { taskId: "login", kind: "command" } as const;
    const row = deriveAssistantRowTasks(assistantId, [
      task("login", 2, { pendingBackgroundTasks: [{ ...work, needsUserAction: true }] }),
      task("build", 1, { pendingBackgroundTasks: [{ ...work, awaited: true }] }),
      task("left a dev server", 0, { pendingBackgroundTasks: [work] }),
    ]);

    expect(row.tasks.map(({ title, state }) => [title, state])).toEqual([
      ["login", "needs-user"],
      ["build", "working"],
      ["left a dev server", "done"],
    ]);
    expect(row.working).toBe(2);
  });

  it("leaves out archived tasks and the agents a task started itself", () => {
    const row = deriveAssistantRowTasks(assistantId, [
      task("own", 1),
      task("archived", 2, { archivedAt: DateTime.makeUnsafe(0) }),
      task("nested", 3, {
        lineage: {
          parentThreadId: ThreadId.make("own"),
          relationshipToParent: "subagent",
          rootThreadId: assistantId,
        },
      }),
    ]);

    expect(row.tasks.map(({ threadId }) => threadId)).toEqual(["own"]);
  });
});

it("says what an idle assistant is up to without claiming it has no messages", () => {
  const idle = { goal: null, itemCount: 3 };
  const goal = { objective: "Reach more shop owners", status: "active" } as const;
  expect(assistantRowSummary({ goal: null, itemCount: 0 }, false)).toBe("No messages yet");
  expect(assistantRowSummary(idle, false)).toBe("Ready");
  expect(assistantRowSummary({ ...idle, goal }, false)).toBe("Reach more shop owners");
  expect(assistantRowSummary({ ...idle, goal }, true)).toBe("New reply");
  const lastMessagePreview = "Three founders replied.";
  expect(assistantRowSummary({ ...idle, goal, lastMessagePreview }, true)).toBe(lastMessagePreview);
});
