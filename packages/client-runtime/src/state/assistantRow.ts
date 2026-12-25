import * as DateTime from "effect/DateTime";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ThreadShell } from "@t3tools/contracts/orchestrationV2";
import { copySorted } from "@t3tools/shared/Array";

import type { EnvironmentThreadShell } from "./models.ts";
import { formatSubagentDisplayTitle, subagentCardDetail } from "./subagentDisplay.ts";
import { isSubagentShellActive, shellSubagentStatus } from "./threadSubagents.ts";

/** A row shows one narrow line, so the rest of a long reply is not worth cleaning. */
const PREVIEW_SOURCE_LENGTH = 400;

const ASSISTANT_ROW_TASK_LIMIT = 4;

/** What an assistant's row says under its name while no status takes the line: its last message. */
export function assistantRowPreview(thread: {
  readonly source?: Pick<EnvironmentThreadShell["source"], "latestVisibleMessage"> | undefined;
}): string | null {
  return subagentCardDetail(
    thread.source?.latestVisibleMessage?.text.slice(0, PREVIEW_SOURCE_LENGTH),
  );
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
  readonly total: number;
  readonly working: number;
}

type TaskShell = Pick<
  OrchestrationV2ThreadShell,
  | "id"
  | "title"
  | "lineage"
  | "status"
  | "activityRunStatus"
  | "pendingRuntimeRequest"
  | "createdAt"
  | "archivedAt"
>;

function taskState(shell: TaskShell): AssistantTaskState {
  if (shell.pendingRuntimeRequest !== null) return "needs-user";
  if (isSubagentShellActive(shell)) return "working";
  const status = shellSubagentStatus(shell);
  if (status === "failed") return "failed";
  return status === "cancelled" || status === "interrupted" ? "stopped" : "done";
}

/** The tasks an assistant started itself. Agents its tasks started belong to those tasks. */
export function deriveAssistantRowTasks(
  assistantId: ThreadId,
  descendants: ReadonlyArray<TaskShell>,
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
    total: own.length,
    working: own.filter(({ state }) => !settled(state)).length,
  };
}
