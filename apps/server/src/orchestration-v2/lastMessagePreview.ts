import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts/orchestrationV2";
import { isAttachmentOnlyBootstrapPrompt } from "@t3tools/shared/composerContextReferences";
import * as DateTime from "effect/DateTime";

import { plainSearchText } from "./messageSearchIndex.ts";

/** Every shell snapshot carries this per assistant, so it holds one wide row and no more. */
const LAST_MESSAGE_PREVIEW_MAX_LENGTH = 120;

/** Code points read from a message, so a long reply costs its row no more than a short one. */
export const LAST_MESSAGE_PREVIEW_SOURCE_LENGTH = 2_000;

const firstCodePoints = (text: string, count: number) => {
  // A code point takes at most two units.
  const units = text.slice(0, count * 2);
  return units.length <= count ? units : [...units].slice(0, count).join("");
};

const withoutMarkdown = (text: string) =>
  text
    .replace(/^[ \t]*(?:```|~~~).*$/gm, "")
    .replace(/^[ \t]*(?:#{1,6}|>+|[-*+]|\d+[.)])[ \t]+/gm, "")
    .replace(/^[ \t]*(?:[-*_][ \t]*){3,}$/gm, "")
    .replace(/(\*{1,3}|~~)(?=\S)([^\n]*?\S)\1/g, "$2")
    .replace(/(?<![\w_])(_{1,3})(?=[^\s_])([^\n]*?[^\s_])\1(?![\w_])/g, "$2")
    .replace(/`+/g, "");

/** A message on one line, as plain words, cut to what an assistant's row can show. */
export function lastMessagePreview(message: string): string | undefined {
  const source = firstCodePoints(message, LAST_MESSAGE_PREVIEW_SOURCE_LENGTH);
  const line = withoutMarkdown(plainSearchText(source.replace(/^Ultrathink:\s*/i, "")))
    .replace(/\s+/g, " ")
    .trim();
  if (line === "") return undefined;
  if (line.length <= LAST_MESSAGE_PREVIEW_MAX_LENGTH) return line;
  return `${line
    .slice(0, LAST_MESSAGE_PREVIEW_MAX_LENGTH - 1)
    .replace(/[\uD800-\uDBFF]$/, "")
    .trimEnd()}…`;
}

/** Mirrors ProjectionStore's `lastMessageText`. */
export function lastMessagePreviewFromProjection(
  projection: Pick<OrchestrationV2ThreadProjection, "messages" | "runs" | "thread">,
): string | undefined {
  if (projection.thread.threadRole !== "assistant") return undefined;
  const rolledBack = new Set(
    projection.runs.filter((run) => run.status === "rolled_back").map((run) => run.id),
  );
  const latest = projection.messages
    .filter(
      (message) =>
        !message.streaming &&
        (message.role === "assistant" ||
          (message.role === "user" &&
            message.createdBy === "user" &&
            message.scheduledTaskId === undefined)) &&
        (message.runId === null || !rolledBack.has(message.runId)) &&
        message.text.trim() !== "" &&
        !isAttachmentOnlyBootstrapPrompt(message.text),
    )
    .toSorted(
      (left, right) =>
        DateTime.toEpochMillis(right.createdAt) - DateTime.toEpochMillis(left.createdAt) ||
        (left.id < right.id ? 1 : -1),
    )[0];
  return latest === undefined ? undefined : lastMessagePreview(latest.text);
}
