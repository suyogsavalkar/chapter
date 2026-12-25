import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import { mSource, msg, type M } from "gt-i18n";

import type { EnvironmentProject } from "./models.ts";

/** Why the list's New assistant action cannot start one. */
export type NewAssistantProblem =
  /** The list's filter leaves no project to work in, though others exist. */
  | "no-match"
  /** Projects match the filter, but none can take an assistant from this connection. */
  | "filter-unavailable"
  /** Projects exist, but none can take an assistant from this connection. */
  | "unavailable";

/** What the list's New assistant action can do right now. */
type NewAssistantTarget<P> =
  | { readonly kind: "project"; readonly project: P }
  /** There is no project to work in yet, so the action starts by adding one. */
  | { readonly kind: "needs-project" }
  | { readonly kind: NewAssistantProblem };

/**
 * An assistant needs a project to work in, but the list's action names none. Takes the first
 * preferred project that can hold one, then the first of `projects`. A filtered list only offers
 * what its filter shows, so an assistant never starts somewhere the user filtered out.
 */
export function resolveNewAssistantTarget<
  P extends Pick<EnvironmentProject, "archivedAt" | "environmentId" | "id" | "isScratch">,
>(input: {
  readonly projects: readonly P[];
  /** Whether the list's filter shows this project; null while the list is unfiltered. */
  readonly inFilter: ((project: P) => boolean) | null;
  readonly preferred: readonly (ScopedProjectRef | null | undefined)[];
  readonly canCreate: (project: P) => boolean;
  /** Another checkout to use in its place. Ignored when that one could not have been picked. */
  readonly redirect?: (project: P) => P;
}): NewAssistantTarget<P> {
  const isUsable = (project: P) => project.archivedAt == null && project.isScratch !== true;
  const matches = (project: P) => isUsable(project) && input.inFilter?.(project) !== false;
  const usable = input.projects.filter(isUsable);
  if (usable.length === 0) return { kind: "needs-project" };
  const matching = usable.filter(matches);
  if (matching.length === 0) return { kind: "no-match" };
  const candidates = matching.filter(input.canCreate);
  const project =
    input.preferred
      .map((ref) =>
        candidates.find(
          (candidate) =>
            candidate.id === ref?.projectId && candidate.environmentId === ref.environmentId,
        ),
      )
      .find((candidate) => candidate !== undefined) ?? candidates[0];
  if (project === undefined)
    return { kind: input.inFilter === null ? "unavailable" : "filter-unavailable" };
  const redirected = input.redirect?.(project) ?? project;
  return {
    kind: "project",
    project: matches(redirected) && input.canCreate(redirected) ? redirected : project,
  };
}

const PROBLEM_DETAILS = {
  "no-match": msg(
    "An assistant needs a project, and none matches the current filter. Clear the filter or add a project.",
  ),
  "filter-unavailable": msg(
    "The current filter only shows projects on computers that are offline, out of date, or don't let you start work. Connect one of them or clear the filter.",
  ),
  unavailable: msg(
    "Chapter needs a connected computer that is up to date and lets you start work.",
  ),
} as const satisfies Record<NewAssistantProblem, unknown>;

export function newAssistantProblemCopy(problem: NewAssistantProblem, resolve: M = mSource) {
  return {
    title: resolve(msg("Can't create an assistant right now")),
    description: resolve(PROBLEM_DETAILS[problem]),
  };
}
