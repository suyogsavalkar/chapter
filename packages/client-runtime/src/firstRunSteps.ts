import type { subscriptionReadiness } from "./state/subscriptionReadiness.ts";
import type { WorkspaceState } from "./state/workspace.ts";

const FIRST_RUN_STEPS = ["connect", "name", "chat"] as const;
export type FirstRunStep = (typeof FIRST_RUN_STEPS)[number];

/** The steps a user can open. The last one is the assistant's own chat. */
export type FirstRunOpenStep = Exclude<FirstRunStep, "chat">;

export interface FirstRunFacts {
  /** Where the user chose to be. It outlives a reload, so facts below can have changed since. */
  readonly openStep: FirstRunOpenStep;
  readonly subscription: ReturnType<typeof subscriptionReadiness>;
  /** The assistant exists on the server. */
  readonly created: boolean;
}

export interface FirstRunStepProgress {
  readonly step: FirstRunStep;
  readonly status: "current" | "complete" | "upcoming";
  readonly canOpen: boolean;
}

/**
 * The open step stays put when a subscription stops being ready, so a failed check never takes
 * the name field away from someone typing in it; `canCreateFirstAssistant` holds them there.
 */
export function firstRunProgress(facts: FirstRunFacts): {
  readonly current: FirstRunStep;
  readonly steps: ReadonlyArray<FirstRunStepProgress>;
} {
  const current = facts.created ? "chat" : facts.openStep;
  const complete = {
    connect: facts.created || facts.subscription === "ready",
    name: facts.created,
    chat: false,
  };
  const canOpen = {
    connect: !facts.created,
    name: !facts.created && facts.subscription === "ready",
    chat: facts.created,
  };
  return {
    current,
    steps: FIRST_RUN_STEPS.map((step) => ({
      step,
      status: step === current ? "current" : complete[step] ? "complete" : "upcoming",
      canOpen: canOpen[step],
    })),
  };
}

export function canCreateFirstAssistant(input: {
  readonly name: string;
  readonly subscription: FirstRunFacts["subscription"];
  readonly busy: boolean;
}): boolean {
  return !input.busy && input.subscription === "ready" && input.name.trim().length > 0;
}

/**
 * Whether a client that just connected its first computer should help name an assistant. Any thread
 * or a second project means the user is not new, which drops the offer for good; one project can be
 * the server's own. A computer that has not listed its threads could still hold some, so an
 * unreachable one means wait.
 */
export function firstAssistantOffer(input: {
  readonly workspace: Pick<
    WorkspaceState,
    "isLoadingConnections" | "hasReadyEnvironment" | "hasSyncingConnectedEnvironment"
  >;
  /** Every enabled computer has a thread list, live or cached. */
  readonly allListed: boolean;
  readonly threadCount: number;
  readonly projectCount: number;
}): "wait" | "offer" | "drop" {
  if (input.threadCount > 0 || input.projectCount > 1) return "drop";
  const { workspace } = input;
  return input.allListed &&
    !workspace.isLoadingConnections &&
    workspace.hasReadyEnvironment &&
    !workspace.hasSyncingConnectedEnvironment
    ? "offer"
    : "wait";
}
