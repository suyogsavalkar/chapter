import { describe, expect, it } from "vite-plus/test";
import * as DateTime from "effect/DateTime";
import { ThreadId } from "@t3tools/contracts/baseSchemas";

import { assistantRowPreview, deriveAssistantRowTasks } from "./assistantRow.ts";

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
  it("lists working tasks before newer finished ones, and counts what it leaves out", () => {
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
    expect(row).toMatchObject({ total: 5, working: 1 });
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
    expect(row.total).toBe(1);
  });
});

it("previews an assistant's last message as one line of plain text", () => {
  const latestVisibleMessage = {
    text: "## Script\n\n- **Hook** is done\n- See [draft](https://example.com)",
  };
  expect(
    assistantRowPreview({ source: { latestVisibleMessage } } as Parameters<
      typeof assistantRowPreview
    >[0]),
  ).toBe("Script Hook is done See draft");
  expect(assistantRowPreview({})).toBeNull();
});
