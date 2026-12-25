import type { subscriptionReadiness } from "./state/subscriptionReadiness.ts";

export const FIRST_RUN_STEPS = ["connect", "name", "chat"] as const;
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
