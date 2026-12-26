import {
  isAssistantThread,
  type OrchestrationV2AppThread,
  type OrchestrationV2RunAttempt,
  type OrchestrationV2TurnItem,
} from "@t3tools/contracts/orchestrationV2";
import type { ToolCallVisibility } from "@t3tools/contracts/settings";
import { msg, part, plural } from "gt-i18n";
import type { M } from "gt-i18n";
import * as DateTime from "effect/DateTime";

import {
  providerErrorPresentation,
  summarizedSteps,
  toolGroupAction,
  toolGroupActionCount,
  toolGroupActionLabel,
  toolGroupSummaryKind,
  workEntryDisplayIndicatesToolFailure,
  type WorkLogPresentationEntry,
} from "./presentation.ts";

/**
 * Whether a timeline reads like messaging a person: work shows as one plain line until opened.
 * A tool call setting the user picked wins outright, and a thread whose shell is missing keeps the
 * standard timeline. A conversation (below) is always calm, whatever that setting.
 */
export function showsCalmTimeline(
  thread: Pick<OrchestrationV2AppThread, "threadRole"> | null,
  toolCallVisibility: ToolCallVisibility,
): boolean {
  return thread !== null && toolCallVisibility === "showAll" && isAssistantThread(thread);
}

/**
 * Whether an assistant chat reads as a conversation: replies in bubbles, live work as a passing
 * trace, and finished work gone. Turning its coding tools on brings the work back.
 */
export function showsConversationTimeline(
  thread: Pick<OrchestrationV2AppThread, "threadRole"> | null,
  showCodingTools: boolean,
): boolean {
  return thread !== null && !showCodingTools && isAssistantThread(thread);
}

/**
 * Whether a conversation still shows a settled turn's work: when the turn never replied, or a step
 * failed after the last thing it said. `sinceReply` is `null` for a turn without a reply.
 */
export function conversationKeepsWork(
  sinceReply: ReadonlyArray<WorkLogPresentationEntry> | null,
): boolean {
  return sinceReply === null || countFailedSteps(sinceReply) > 0;
}

/** When a newer attempt replaced this one: `undefined` if none did, `null` if the time is unknown. */
export function attemptSupersededAtMs(
  attempt: Pick<OrchestrationV2RunAttempt, "status" | "completedAt"> | undefined,
): number | null | undefined {
  if (attempt?.status !== "superseded") return undefined;
  return attempt.completedAt === null ? null : DateTime.toEpochMillis(attempt.completedAt);
}

/**
 * A finished reply stays in the chat. A steer can mark the draft it cut off completed, so a reply
 * from a superseded attempt stays only as an explicit final answer or if it finished first.
 */
export function calmTimelineKeepsReply(
  item: OrchestrationV2TurnItem | undefined,
  supersededAtMs: number | null | undefined,
): boolean {
  if (item === undefined) return true;
  if (item.type !== "assistant_message") return false;
  if (item.phase === "final_answer") return true;
  if (item.status !== "completed") return false;
  if (supersededAtMs === undefined) return true;
  return (
    item.phase === undefined &&
    item.completedAt !== null &&
    supersededAtMs !== null &&
    DateTime.toEpochMillis(item.completedAt) < supersededAtMs
  );
}

/**
 * Steps that need the user, so no summary or fold may hide them: a request still waiting for an
 * answer, and a stopped run, whose row carries the retry for an interrupted workspace setup.
 */
export function calmTimelineKeepsStep(entry: WorkLogPresentationEntry): boolean {
  // A deferred turn's anchor stands for the whole turn's work, whatever its own type.
  if (entry.structuredPayload?.deferredWork !== undefined) return false;
  if (entry.itemType === "run_interrupt_result") return true;
  return (
    (entry.itemType === "approval_request" || entry.itemType === "user_input_request") &&
    entry.toolLifecycleStatus === "inProgress" &&
    entry.questionAnswer === undefined
  );
}

/** A background command's notice quotes the command, so it needs a summary even on its own. */
export function calmTimelineSummarizesNotice(item: OrchestrationV2TurnItem | undefined): boolean {
  return item?.type === "notification" && item.source.kind === "command";
}

/** A notice's own status says it was delivered; its outcome says how the command went. */
function isFailedNotice({ structuredPayload: item }: WorkLogPresentationEntry): boolean {
  return item?.type === "notification" && item.outcome === "failed";
}

/** Whether a failed agent's own row is among `entries`, so its notice reports the same failure. */
function reportsListedFailure(
  { structuredPayload: notice }: WorkLogPresentationEntry,
  entries: ReadonlyArray<WorkLogPresentationEntry>,
): boolean {
  if (notice?.type !== "notification") return false;
  const { source } = notice;
  if (source.kind !== "subagent" && source.kind !== "delegated_task") return false;
  return entries.some(({ structuredPayload: item }) => {
    if (item?.type !== "subagent" || item.status !== "failed") return false;
    return (
      (item.childThreadId !== null && item.childThreadId === source.childThreadId) ||
      (source.kind === "delegated_task" && source.taskIds.includes(item.subagentId))
    );
  });
}

export function countFailedSteps(entries: ReadonlyArray<WorkLogPresentationEntry>): number {
  const steps = entries.filter(
    (entry) => entry.itemType !== "notification" && entry.itemType !== "reasoning",
  );
  return (
    summarizedSteps(steps).filter(workEntryDisplayIndicatesToolFailure).length +
    entries.filter((entry) => isFailedNotice(entry) && !reportsListedFailure(entry, entries)).length
  );
}

/** Says a collapsed line hides failures, in the line itself rather than only to screen readers. */
export function withFailedSteps(summary: string, failedCount: number, resolve: M): string {
  return failedCount === 0
    ? summary
    : resolve(
        msg`${{ summary }} · ${plural(
          { count: failedCount },
          {
            one: part`${{ count: failedCount }} step failed`,
            other: part`${{ count: failedCount }} steps failed`,
          },
        )}`,
      );
}

/** Steps that report on the turn, such as a provider retry or a stop, rather than use a tool. */
function isNote(entry: WorkLogPresentationEntry): boolean {
  return entry.itemType === "user_input_request" || toolGroupAction(entry) === "update";
}

/** One plain line for a group of settled work, without its commands, paths or tool names. */
export function calmWorkSummary(
  entries: ReadonlyArray<WorkLogPresentationEntry>,
  resolve: M,
): string {
  const steps = summarizedSteps(entries.filter((entry) => entry.itemType !== "reasoning"));
  if (steps.length === 0) return resolve(msg({ context: "noun, a reasoning step" })`Thought`);
  // A permission the user declined is an answer, not a failed step.
  if (steps.every((entry) => entry.itemType === "approval_request")) {
    return calmStepLabel(steps[0]!, resolve);
  }
  const failedCount = countFailedSteps(entries);
  if (
    failedCount > 0 &&
    steps.every((entry) => workEntryDisplayIndicatesToolFailure(entry) || isFailedNotice(entry))
  ) {
    return resolve(
      msg`${plural(
        { count: failedCount },
        {
          one: part`${{ count: failedCount }} step failed`,
          other: part`${{ count: failedCount }} steps failed`,
        },
      )}`,
    );
  }
  return withFailedSteps(settledLabel(steps, resolve), failedCount, resolve);
}

function settledLabel(steps: ReadonlyArray<WorkLogPresentationEntry>, resolve: M): string {
  const tools = steps.filter((entry) => !isNote(entry));
  if (tools.length === 0) {
    return steps.length === 1
      ? calmStepLabel(steps[0]!, resolve)
      : toolGroupActionLabel("update", steps.length, resolve);
  }
  const kind = toolGroupSummaryKind(tools);
  switch (kind) {
    case "browser":
      return resolve(msg("Checked browser"));
    case "search":
      return resolve(msg("Searched the web"));
    case "read":
    case "edit": {
      // Only files that were really read or changed; the failures are counted beside them.
      const done = tools.filter(
        (entry) =>
          (entry.toolLifecycleStatus ?? "completed") === "completed" &&
          !workEntryDisplayIndicatesToolFailure(entry),
      );
      return done.length === 0
        ? toolGroupActionLabel("other", tools.length, resolve)
        : toolGroupActionLabel(kind, toolGroupActionCount(kind, done), resolve);
    }
    default:
      return toolGroupActionLabel("other", tools.length, resolve);
  }
}

/** Names a step that is not a tool call. Its own title can be a provider's raw text. */
export function calmStepLabel(entry: WorkLogPresentationEntry, resolve: M): string {
  const item = entry.structuredPayload;
  switch (entry.itemType) {
    case "approval_request":
      return entry.toolLifecycleStatus === "inProgress"
        ? resolve(msg("Approval requested"))
        : resolve(msg("Asked for permission"));
    case "user_input_request":
      return entry.questionAnswer === undefined
        ? resolve(msg("Input requested"))
        : resolve(msg("Answered questions"));
    case "run_interrupt_result":
      return resolve(msg("Run interrupted"));
    case "error":
      return item?.type === "error"
        ? providerErrorPresentation({ ...item, title: null }, resolve).label
        : resolve(msg("Provider error"));
    default:
      return toolGroupActionLabel("update", 1, resolve);
  }
}

/** One plain line for work still running, named after its current step. */
export function calmLiveWorkSummary(
  current: WorkLogPresentationEntry,
  entries: ReadonlyArray<WorkLogPresentationEntry>,
  resolve: M,
): string {
  return withFailedSteps(liveLabel(current, resolve), countFailedSteps(entries), resolve);
}

function liveLabel(current: WorkLogPresentationEntry, resolve: M): string {
  if (current.itemType === "reasoning") return resolve(msg("Thinking"));
  if (current.itemType !== "notification" && isNote(current)) {
    return calmStepLabel(current, resolve);
  }
  switch (toolGroupAction(current)) {
    case "browser":
      return resolve(msg("Checking browser…"));
    case "search":
      return resolve(msg("Searching the web…"));
    default:
      // The row above already says "Working for 12s".
      return resolve(msg("Using tools…"));
  }
}
