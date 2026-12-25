import { mSource } from "gt-i18n";
import { describe, expect, it } from "vite-plus/test";

import { calmLiveWorkSummary, calmWorkSummary, showsCalmTimeline } from "./calmTimeline.ts";
import type { WorkLogPresentationEntry } from "./presentation.ts";

const step = (fields: Partial<WorkLogPresentationEntry>): WorkLogPresentationEntry => ({
  id: "step",
  createdAt: "2026-12-25T00:00:00.000Z",
  label: "Ran command",
  tone: "tool",
  itemType: "command_execution",
  toolLifecycleStatus: "completed",
  ...fields,
});
const command = step({ command: "cat /Users/me/secret.txt", detail: "cat /Users/me/secret.txt" });
const failed = step({ command: "npm test", toolLifecycleStatus: "failed" });
const browser = step({ itemType: "dynamic_tool", label: "mcp__t3-code__preview_click" });
const search = step({ itemType: "web_search", label: "Searched the web" });
const edit = step({ itemType: "file_change", label: "Changed a.ts", changedFiles: ["/repo/a.ts"] });
const thought = step({ itemType: "reasoning", tone: "thinking", detail: "Look at /etc/hosts" });
const approval = step({ itemType: "approval_request", label: "Run rm -rf /tmp/x" });
const failedEdit = step({ ...edit, changedFiles: ["/repo/b.ts"], toolLifecycleStatus: "failed" });
const item = (fields: object) =>
  fields as NonNullable<WorkLogPresentationEntry["structuredPayload"]>;
const question = step({ itemType: "user_input_request", label: "Pick a branch in /repo" });
const retry = step({
  itemType: "error",
  tone: "info",
  label: "529 overloaded at /v1/messages",
  structuredPayload: item({
    type: "error",
    status: "completed",
    title: "529 overloaded at /v1/messages",
    failure: { class: "provider_error", message: "529" },
    retry: { attempt: 1, maxAttempts: null },
  }),
});
const failedAgent = step({
  itemType: "subagent",
  toolLifecycleStatus: "failed",
  structuredPayload: item({ type: "subagent", status: "failed", childThreadId: "child" }),
});
const failedNotice = (source: object) =>
  step({
    itemType: "notification",
    tone: "info",
    structuredPayload: item({ type: "notification", outcome: "failed", source }),
  });

describe("showsCalmTimeline", () => {
  it.each([
    [{ threadRole: "assistant" }, "showAll", true],
    [{ threadRole: "assistant" }, "hideSuccessful", false],
    [{ threadRole: "assistant" }, "hideAll", false],
    [{ threadRole: "assistant" }, "zen", false],
    [{}, "showAll", false],
    [null, "showAll", false],
  ] as const)("%j with %s: %s", (thread, visibility, expected) => {
    expect(showsCalmTimeline(thread, visibility)).toBe(expected);
  });
});

describe("calm work summaries", () => {
  it.each([
    ["one tool", [command], "Used 1 tool"],
    ["mixed tools", [command, thought, browser, edit], "Used 3 tools"],
    ["browser", [browser, browser], "Checked browser"],
    ["web search", [search], "Searched the web"],
    ["files", [edit], "Changed 1 file"],
    ["thinking alone", [thought], "Thought"],
    ["a granted approval beside its tool", [approval, command], "Used 1 tool"],
    ["an approval alone", [approval], "Asked for permission"],
    [
      "a declined approval",
      [step({ ...approval, toolLifecycleStatus: "declined" })],
      "Asked for permission",
    ],
    ["a note alone", [retry], "Provider recovered (1 retry)"],
    ["a question titled by the provider", [question], "Input requested"],
    [
      "a failed notice",
      [command, failedNotice({ kind: "command" })],
      "Used 1 tool · 1 step failed",
    ],
    [
      "a failed agent and its notice",
      [command, failedAgent, failedNotice({ kind: "subagent", childThreadId: "child" })],
      "Used 2 tools · 1 step failed",
    ],
    ["one good and one failed edit", [edit, failedEdit], "Changed 1 file · 1 step failed"],
    ["a recovered failure", [failed, command, command], "Used 3 tools · 1 step failed"],
    ["a failed check", [step({ ...browser, toolLifecycleStatus: "failed" })], "1 step failed"],
    ["only failures", [failed, failed], "2 steps failed"],
  ] as const)("settled: %s", (_name, entries, expected) => {
    expect(calmWorkSummary(entries, mSource)).toBe(expected);
  });

  it.each([
    [command, [command], "Using tools…"],
    [browser, [command, browser], "Checking browser…"],
    [thought, [thought], "Thinking"],
    [question, [question], "Input requested"],
    [command, [failed, command], "Using tools… · 1 step failed"],
  ] as const)("live: %#", (current, entries, expected) => {
    expect(calmLiveWorkSummary(current, entries, mSource)).toBe(expected);
  });
});
