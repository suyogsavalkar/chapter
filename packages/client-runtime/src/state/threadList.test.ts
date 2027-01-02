import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import type { EnvironmentThreadShell } from "./models.ts";
import { partitionThreadList } from "./threadList.ts";

function shell(
  id: string,
  snoozedUntil: string | null,
  snoozedAt: string | null = null,
): EnvironmentThreadShell {
  const thread: Partial<EnvironmentThreadShell> = {
    id: ThreadId.make(id),
    environmentId: EnvironmentId.make("env-a"),
    projectId: ProjectId.make("project-a"),
    title: id,
    updatedAt: "2026-04-10T00:00:00.000Z",
    archivedAt: null,
    lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: ThreadId.make(id) },
    snoozedUntil,
    snoozedAt,
  };
  return thread as EnvironmentThreadShell;
}

describe("partitionThreadList", () => {
  it("orders snoozed threads by wake time, missing or invalid wakes first, undated ties in input order", () => {
    const partition = partitionThreadList({
      threads: [
        shell("late", "2026-04-12T09:00:00.000Z"),
        shell("tie-a", "2026-04-11T09:00:00.000Z"),
        shell("invalid", "not a date"),
        shell("early", "2026-04-10T13:00:00.000Z"),
        shell("tie-b", "2026-04-11T09:00:00.000Z"),
        shell("missing", null),
      ],
      now: "2026-04-10T12:00:00.000Z",
      overrideThread: (thread) => ({ section: "snoozed", thread }),
    });

    expect(partition.snoozedThreads.map((thread) => thread.id)).toEqual([
      "invalid",
      "missing",
      "early",
      "tie-a",
      "tie-b",
      "late",
    ]);
  });

  it("lists every assistant once, above the threads, in an order its activity cannot change", () => {
    const assistant = (id: string, patch: Partial<EnvironmentThreadShell> = {}) => ({
      ...shell(id, null),
      createdAt: "2026-04-01T00:00:00.000Z",
      threadRole: "assistant" as const,
      ...patch,
    });
    const chat = (id: string, patch: Partial<EnvironmentThreadShell> = {}) => ({
      ...shell(id, null),
      createdAt: "2026-04-01T00:00:00.000Z",
      ...patch,
    });
    const listing = (workingId: string) => {
      const partition = partitionThreadList({
        threads: [
          chat("chat"),
          // Work an assistant hands off lists under it, not among the threads.
          chat("delegated", {
            lineage: {
              parentThreadId: ThreadId.make("first"),
              relationshipToParent: "subagent",
              rootThreadId: ThreadId.make("first"),
            },
          }),
          assistant("second", { activeOrderKey: "n" }),
          assistant("settled-before", {
            settledOverride: "settled",
            settledAt: "2026-04-02T00:00:00.000Z",
          }),
          assistant("first", { activeOrderKey: "g" }),
          assistant("pinned", { pinnedAt: "2026-04-02T00:00:00.000Z", pinOrderKey: "g" }),
          assistant("archived", { archivedAt: "2026-04-02T00:00:00.000Z" }),
          chat("pinned-chat", { pinnedAt: "2026-04-02T00:00:00.000Z", pinOrderKey: "a" }),
        ],
        now: "2026-04-10T12:00:00.000Z",
        workingShelfEnabled: true,
        isWorking: (thread) => thread.id === workingId,
        inboxReturnAt: () => undefined,
        // A drop's optimistic section must not list an assistant twice.
        overrideThread: (thread) => (thread.id === "first" ? { section: "active", thread } : null),
      });
      return {
        assistants: partition.assistantThreads.map((thread) => thread.id),
        others: [
          ...partition.pinnedThreads,
          ...partition.activeThreads,
          ...partition.workingThreads,
          ...partition.settledThreads,
        ].map((thread) => thread.id),
        searchable: partition.searchableThreads.length,
      };
    };

    const idle = listing("nobody");
    expect(idle).toEqual({
      assistants: ["pinned", "first", "second", "settled-before"],
      others: ["pinned-chat", "chat"],
      searchable: 6,
    });
    expect(listing("second")).toEqual(idle);
  });

  it("orders equal wake times by most recently snoozed first", () => {
    const indefinitely = "9999-12-31T23:59:59.000Z";
    const partition = partitionThreadList({
      threads: [
        shell("forever-old", indefinitely, "2026-04-08T09:00:00.000Z"),
        shell("tie-old", "2026-04-11T09:00:00.000Z", "2026-04-09T09:00:00.000Z"),
        shell("forever-new", indefinitely, "2026-04-10T09:00:00.000Z"),
        shell("tie-unknown", "2026-04-11T09:00:00.000Z"),
        shell("tie-new", "2026-04-11T09:00:00.000Z", "2026-04-10T10:00:00.000Z"),
        shell("forever-mid", indefinitely, "2026-04-09T09:00:00.000Z"),
      ],
      now: "2026-04-10T12:00:00.000Z",
      overrideThread: (thread) => ({ section: "snoozed", thread }),
    });

    expect(partition.snoozedThreads.map((thread) => thread.id)).toEqual([
      "tie-new",
      "tie-old",
      "tie-unknown",
      "forever-new",
      "forever-mid",
      "forever-old",
    ]);
  });
});
