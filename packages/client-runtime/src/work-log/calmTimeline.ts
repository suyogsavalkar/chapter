import {
  isAssistantThread,
  type OrchestrationV2AppThread,
  type OrchestrationV2TurnItem,
} from "@t3tools/contracts/orchestrationV2";
import type { ToolCallVisibility } from "@t3tools/contracts/settings";
import { msg, part, plural } from "gt-i18n";
import type { M } from "gt-i18n";

import {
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
 * The only gate, so another per-assistant condition belongs here. A tool call setting the user
 * picked wins outright, and a thread whose shell is missing keeps the standard timeline.
 */
export function showsCalmTimeline(
  thread: Pick<OrchestrationV2AppThread, "threadRole"> | null,
  toolCallVisibility: ToolCallVisibility,
): boolean {
  return thread !== null && toolCallVisibility === "showAll" && isAssistantThread(thread);
}

/** A finished reply stays in the chat; a draft that was cut off folds with the work around it. */
export function calmTimelineKeepsReply(item: OrchestrationV2TurnItem | undefined): boolean {
  return item === undefined || (item.type === "assistant_message" && item.status === "completed");
}

/** A background command's notice quotes the command, so it needs a summary even on its own. */
export function calmTimelineSummarizesNotice(item: OrchestrationV2TurnItem | undefined): boolean {
  return item?.type === "notification" && item.source.kind === "command";
}

/** A notice's own status says it was delivered; its outcome says how the command went. */
function isFailedNotice({ structuredPayload: item }: WorkLogPresentationEntry): boolean {
  return item?.type === "notification" && item.outcome === "failed";
}

export function countFailedSteps(entries: ReadonlyArray<WorkLogPresentationEntry>): number {
  return summarizedSteps(entries).filter(
    (entry) => workEntryDisplayIndicatesToolFailure(entry) || isFailedNotice(entry),
  ).length;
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
  if (steps.every((entry) => entry.itemType === "approval_request")) {
    return resolve(msg("Asked for permission"));
  }
  const failedCount = countFailedSteps(steps);
  if (failedCount === steps.length) {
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
    const [note] = steps;
    // A finished command's notice can repeat the command.
    return steps.length === 1 && note !== undefined && note.itemType !== "notification"
      ? note.label
      : toolGroupActionLabel("update", steps.length, resolve);
  }
  const kind = toolGroupSummaryKind(tools);
  switch (kind) {
    case "browser":
      return resolve(msg("Checked browser"));
    case "search":
      return resolve(msg("Searched the web"));
    case "read":
    case "edit":
      return toolGroupActionLabel(kind, toolGroupActionCount(kind, tools), resolve);
    default:
      return toolGroupActionLabel("other", tools.length, resolve);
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
  if (current.itemType !== "notification" && isNote(current)) return current.label;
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
