import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts/orchestrationV2";
import { isAttachmentOnlyBootstrapPrompt } from "@t3tools/shared/composerContextReferences";
import * as DateTime from "effect/DateTime";

import { plainSearchText } from "./messageSearchIndex.ts";

/** Every shell snapshot carries this per assistant, so it holds one wide row and no more. */
const LAST_MESSAGE_PREVIEW_MAX_LENGTH = 120;

/** Code points read from a message, so a long reply costs its row no more than a short one. */
export const LAST_MESSAGE_PREVIEW_SOURCE_LENGTH = 2_000;

/** Messages tried, newest first, until one has words: the latest may be only an image or a rule. */
export const LAST_MESSAGE_PREVIEW_CANDIDATES = 5;

/**
 * Drops link addresses `plainSearchText` leaves in place: `<…>` addresses, malformed ones, and one
 * the source length cut short, which no longer parses as a link.
 */
const withoutLeftoverAddresses = (text: string, cut: boolean) => {
  const address = [
    ...(cut ? ["[^\\n]*$(?![\\s\\S])"] : []),
    "<[^>\\n]*(?:>[^)\\n]*\\)?)?",
    "\\s*data:[^\\n]*",
    "\\s*(?:[a-z][\\w+.-]*:|\\.{0,2}/|#)\\S*",
  ].join("|");
  return text
    .replace(new RegExp(`(?:\\[(?=!))?!?\\[([^[\\]\\n]*)\\]\\((?:${address})`, "gi"), "$1")
    .replace(new RegExp(`\\]\\((?:${address})`, "gi"), "]");
};

/**
 * Query strings and fragments can hold tokens and `data:` URLs hold whole files, so a row keeps only
 * the readable start of an address, wherever the message has it.
 */
const withoutAddressDetails = (text: string) =>
  text
    .replace(/\bdata:(?:[\w.+-]+\/[\w.+-]+)?[;,]\S*/gi, "")
    .replace(
      /([a-z][a-z\d+.-]*:\/\/)(?:[^\s/?#]*@)?([^\s?#]*)(?:[?#]\S*?([*~`)\].,]*)(?!\S))?/gi,
      "$1$2$3",
    )
    .replace(/[?#&][^\s=]*=\S*?([*~`)\].,]*)(?!\S)/g, "$1");

const withoutMarkdown = (text: string) =>
  text
    .replace(/^[ \t]*(?:```|~~~).*$/gm, "")
    .replace(/^[ \t]*(?:#{1,6}|>+|[-*+]|\d+[.)])[ \t]+/gm, "")
    .replace(/^[ \t]*(?:[-*_][ \t]*){3,}$/gm, "")
    .replace(/(\*{1,3}|~~)(?=\S)([^\n]*?\S)\1/g, "$2")
    .replace(/(?<![\w_])(_{1,3})(?=[^\s_])([^\n]*?[^\s_])\1(?![\w_])/g, "$2")
    .replace(/`+/g, "");

/** A message on one line, as plain words, or undefined when it has none. */
function messageLine(message: string): string | undefined {
  // The database hands over text already cut, so a full-length source counts as cut in both paths.
  const points = Array.from(message.slice(0, LAST_MESSAGE_PREVIEW_SOURCE_LENGTH * 2)).slice(
    0,
    LAST_MESSAGE_PREVIEW_SOURCE_LENGTH,
  );
  const cut = points.length === LAST_MESSAGE_PREVIEW_SOURCE_LENGTH;
  const plain = plainSearchText(points.join("").replace(/^Ultrathink:\s*/i, ""));
  const line = withoutMarkdown(withoutAddressDetails(withoutLeftoverAddresses(plain, cut)))
    .replace(/\s+/g, " ")
    .trim();
  // What formatting alone leaves behind, such as an empty heading or a table's rule.
  return /^[\s*_~`#>|=+\\[\]-]*$/.test(line) || /^[\s|:-]+$/.test(line) ? undefined : line;
}

/** The newest message that reads as words, cut to what an assistant's row can show. */
export function lastMessagePreview(newestFirst: readonly string[]): string | undefined {
  for (const message of newestFirst) {
    const line = messageLine(message);
    if (line === undefined) continue;
    if (line.length <= LAST_MESSAGE_PREVIEW_MAX_LENGTH) return line;
    return `${line
      .slice(0, LAST_MESSAGE_PREVIEW_MAX_LENGTH - 1)
      .replace(/[\uD800-\uDBFF]$/, "")
      .trimEnd()}…`;
  }
  return undefined;
}

/** Mirrors ProjectionStore's `lastMessageTexts`. */
export function lastMessagePreviewFromProjection(
  projection: Pick<OrchestrationV2ThreadProjection, "messages" | "runs" | "thread">,
): string | undefined {
  if (projection.thread.threadRole !== "assistant") return undefined;
  const rolledBack = new Set(
    projection.runs.filter((run) => run.status === "rolled_back").map((run) => run.id),
  );
  return lastMessagePreview(
    projection.messages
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
      )
      .slice(0, LAST_MESSAGE_PREVIEW_CANDIDATES)
      .map((message) => message.text),
  );
}
