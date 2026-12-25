import {
  isAssistantThread,
  type OrchestrationV2ThreadShell,
} from "@t3tools/contracts/orchestrationV2";

/** Scoped thread keys whose assistant shows coding tools. A missing key means hidden. */
export type AssistantCodingTools = Readonly<Record<string, true>>;

export const NO_ASSISTANT_CODING_TOOLS: AssistantCodingTools = {};

/**
 * Whether a thread's chat offers coding tools (git, diffs, terminal, devices). This is a view
 * setting only: it never decides what the agent may run.
 */
export function showsCodingTools(
  thread: Pick<OrchestrationV2ThreadShell, "threadRole"> | null | undefined,
  threadKey: string | null,
  enabled: AssistantCodingTools,
): boolean {
  if (!thread || !isAssistantThread(thread)) return true;
  return threadKey !== null && Object.hasOwn(enabled, threadKey);
}

export function withAssistantCodingTools(
  enabled: AssistantCodingTools,
  threadKey: string,
  show: boolean,
): AssistantCodingTools {
  if (Object.hasOwn(enabled, threadKey) === show) return enabled;
  if (show) return { ...enabled, [threadKey]: true };
  const { [threadKey]: _hidden, ...rest } = enabled;
  return rest;
}

/** Reads a stored value, dropping anything that is not an enabled thread. */
export function readAssistantCodingTools(value: unknown): AssistantCodingTools {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return NO_ASSISTANT_CODING_TOOLS;
  }
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, show]) => (show === true ? [[key, true as const]] : [])),
  );
}
