import * as DateTime from "effect/DateTime";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ThreadShell } from "@t3tools/contracts/orchestrationV2";
import { copySorted } from "@t3tools/shared/Array";
import { backgroundWorkHoldsCompletion } from "@t3tools/shared/orchestrationV2PendingBackgroundWork";
import { mSource, msg } from "gt-i18n";
import type { M } from "gt-i18n";

import type { EnvironmentThreadShell } from "./models.ts";
import { formatSubagentDisplayTitle } from "./subagentDisplay.ts";
import { subagentRequest } from "./threadShell.ts";
import { isSubagentShellActive, shellSubagentStatus } from "./threadSubagents.ts";

const ASSISTANT_ROW_TASK_LIMIT = 4;

/**
 * What an assistant's row says under its name while no status takes the line: its latest message, as
 * a chat list shows one. Servers before `lastMessagePreview` send none, so their rows say less.
 */
export function assistantRowSummary(
  thread: Pick<EnvironmentThreadShell, "goal" | "itemCount" | "lastMessagePreview">,
  unread: boolean,
  resolve: M = mSource,
): string {
  if (thread.lastMessagePreview) return thread.lastMessagePreview;
  if (unread) return resolve(msg("New reply"));
  if (thread.goal?.status === "active") return thread.goal.objective;
  return thread.itemCount === 0
    ? resolve(msg("No messages yet"))
    : resolve(msg({ context: "an assistant with nothing to do right now" })`Ready`);
}

export type AssistantTaskState = "working" | "needs-user" | "failed" | "stopped" | "done";

export interface AssistantRowTask {
  readonly threadId: ThreadId;
  readonly title: string;
  readonly state: AssistantTaskState;
}

export interface AssistantRowTasks {
  /** The tasks the row lists: working ones first, then the newest. */
  readonly tasks: ReadonlyArray<AssistantRowTask>;
  /** Tasks still at work or waiting on the user, listed or not. */
  readonly working: number;
}

/**
 * What an assistant's own row says about tasks before its family is read. "possible" covers tasks
 * that finished before this session, which the shell stream leaves out.
 */
export function assistantTaskHint(
  thread: Pick<
    EnvironmentThreadShell,
    "itemCount" | "pendingBackgroundTasks" | "pendingSubagentRequest" | "runningSubagentCount"
  >,
): "known" | "possible" | "none" {
  if (
    (thread.runningSubagentCount ?? 0) > 0 ||
    thread.pendingSubagentRequest != null ||
    thread.pendingBackgroundTasks.some((task) => task.kind === "subagent")
  ) {
    return "known";
  }
  return thread.itemCount > 0 ? "possible" : "none";
}

function taskState(shell: OrchestrationV2ThreadShell): AssistantTaskState {
  if (subagentRequest(shell) !== null) return "needs-user";
  // Work the task waits on outlives the run that started it. A dev server it left does not count.
  if (
    isSubagentShellActive(shell) ||
    backgroundWorkHoldsCompletion(shell.pendingBackgroundTasks ?? [])
  ) {
    return "working";
  }
  const status = shellSubagentStatus(shell);
  if (status === "failed") return "failed";
  return status === "cancelled" || status === "interrupted" ? "stopped" : "done";
}

/**
 * The tasks an assistant started itself. Agents its tasks started belong to those tasks. Finished
 * tasks can be missing from `descendants` until the thread's family is read, so this has no total.
 */
export function deriveAssistantRowTasks(
  assistantId: ThreadId,
  descendants: ReadonlyArray<OrchestrationV2ThreadShell>,
): AssistantRowTasks {
  const own = descendants
    .filter((shell) => shell.lineage.parentThreadId === assistantId && shell.archivedAt === null)
    .map((shell) => ({ shell, state: taskState(shell) }));
  const settled = (state: AssistantTaskState) => state !== "working" && state !== "needs-user";
  const ordered = copySorted(
    own,
    (left, right) =>
      Number(settled(left.state)) - Number(settled(right.state)) ||
      DateTime.toEpochMillis(right.shell.createdAt) - DateTime.toEpochMillis(left.shell.createdAt),
  );
  return {
    tasks: ordered.slice(0, ASSISTANT_ROW_TASK_LIMIT).map(({ shell, state }) => ({
      threadId: shell.id,
      title: formatSubagentDisplayTitle(shell.title),
      state,
    })),
    working: own.filter(({ state }) => !settled(state)).length,
  };
}
