import type { EnvironmentThreadShell } from "./models.ts";
import {
  sortActiveThreadsByOrderKey,
  sortPinnedThreadsByOrderKey,
  sortSettledThreads,
} from "./threadSort.ts";

/** Which part of the thread list a thread belongs to: Assistants, or the ordinary threads below. */
export type ThreadListRole = "assistant" | "thread";

/** The rows a move steps over: one part of the list, or a surface that lists both parts together. */
export type ThreadMoveScope = ThreadListRole | "all";

/** Why the Assistants section has no rows: the user has none, or a filter hides them. */
export type AssistantListState = "listed" | "filtered" | "none";

type RoleThread = { readonly threadRole?: EnvironmentThreadShell["threadRole"] };

export function threadListRole(thread: RoleThread): ThreadListRole {
  return thread.threadRole === "assistant" ? "assistant" : "thread";
}

export function assistantListState(
  assistantCount: number,
  threads: readonly (RoleThread & Pick<EnvironmentThreadShell, "archivedAt">)[],
): AssistantListState {
  if (assistantCount > 0) return "listed";
  return threads.some(
    (thread) => thread.archivedAt === null && threadListRole(thread) === "assistant",
  )
    ? "filtered"
    : "none";
}

/**
 * The section an assistant row acts in. An assistant keeps its place while it works, and only one
 * settled before it became an assistant is still settled.
 */
export function assistantOrderSection(
  thread: Pick<EnvironmentThreadShell, "pinnedAt" | "settledOverride">,
): "pinned" | "active" | "settled" {
  if (thread.settledOverride === "settled") return "settled";
  return thread.pinnedAt != null ? "pinned" : "active";
}

type SortableAssistant = Parameters<typeof sortPinnedThreadsByOrderKey>[0][number] &
  Parameters<typeof sortActiveThreadsByOrderKey>[0][number] &
  Parameters<typeof sortSettledThreads>[0][number] &
  Pick<EnvironmentThreadShell, "pinnedAt" | "settledOverride">;

/**
 * Pinned assistants, then the rest in their saved order. Neither activity nor a thread group
 * reorders them, so each assistant stays where the user put it.
 */
export function sortAssistantThreads<T extends SortableAssistant>(
  assistants: readonly T[],
): readonly T[] {
  if (assistants.length < 2) return assistants;
  const bySection = { pinned: [] as T[], active: [] as T[], settled: [] as T[] };
  for (const thread of assistants) bySection[assistantOrderSection(thread)].push(thread);
  return [
    ...sortPinnedThreadsByOrderKey(bySection.pinned),
    ...sortActiveThreadsByOrderKey(bySection.active),
    ...sortSettledThreads(bySection.settled),
  ];
}
