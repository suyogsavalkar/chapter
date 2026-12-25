import { describe, expect, it } from "vite-plus/test";
import * as DateTime from "effect/DateTime";
import { ThreadId } from "@t3tools/contracts/baseSchemas";

import { assistantRowSummary, deriveAssistantRowTasks } from "./assistantRow.ts";

const assistantId = ThreadId.make("assistant");

type TaskShell = Parameters<typeof deriveAssistantRowTasks>[1][number];

function task(id: string, minute: number, overrides: Partial<TaskShell> = {}): TaskShell {
  return {
    id: ThreadId.make(id),
    title: `Subagent: ${id}`,
    lineage: {
      parentThreadId: assistantId,
      relationshipToParent: "subagent",
      rootThreadId: assistantId,
    },
    status: "completed",
    pendingRuntimeRequest: null,
    createdAt: DateTime.makeUnsafe(minute * 60_000),
    archivedAt: null,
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
});
