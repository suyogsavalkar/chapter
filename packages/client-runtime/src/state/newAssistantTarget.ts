import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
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

/** What the list shows. Null means it is not filtered that way. */
export interface NewAssistantFilter<P> {
  readonly environment: ((environmentId: EnvironmentId) => boolean) | null;
  readonly project: ((project: P) => boolean) | null;
}

/** What the list's New assistant action can do right now. */
type NewAssistantTarget<E, P> =
  /** The assistant gets a folder of its own on one of these. With several, the user picks. */
  | { readonly kind: "environments"; readonly environments: readonly [E, ...E[]] }
  | { readonly kind: "project"; readonly project: P }
  /** No machine works without a project and there is none yet, so the action adds one. */
  | { readonly kind: "needs-project" }
  | { readonly kind: NewAssistantProblem };

/**
 * Of the machines that can start an assistant without a project, those the list shows. None while
 * the list is filtered to projects, because the assistant then works in one of them.
 */
export function newAssistantEnvironments<E extends { readonly environmentId: EnvironmentId }>(
  environments: readonly E[],
  filter: NewAssistantFilter<never>,
): readonly E[] {
  if (filter.project !== null) return [];
  return environments.filter(({ environmentId }) => filter.environment?.(environmentId) !== false);
}

/**
 * Where the list's New assistant action starts one, never outside what the list's filter shows.
 * Without a machine that makes the assistant its own folder, it works in the first preferred
 * project that can hold it, else in the first of `projects`.
 */
export function resolveNewAssistantTarget<
  E extends { readonly environmentId: EnvironmentId },
  P extends Pick<EnvironmentProject, "archivedAt" | "environmentId" | "id" | "isScratch">,
>(input: {
  /** The machines that can start an assistant without a project, the current one first. */
  readonly environments: readonly E[];
  readonly projects: readonly P[];
  readonly filter: NewAssistantFilter<P>;
  readonly preferred: readonly (ScopedProjectRef | null | undefined)[];
  readonly canCreate: (project: P) => boolean;
  /** Another checkout to use in its place. Ignored when that one could not have been picked. */
  readonly redirect?: (project: P) => P;
}): NewAssistantTarget<E, P> {
  const { filter } = input;
  const [environment, ...others] = newAssistantEnvironments(input.environments, filter);
  if (environment !== undefined)
    return { kind: "environments", environments: [environment, ...others] };

  const open = input.projects.filter((project) => project.archivedAt == null);
  const isShown = (project: P) =>
    filter.environment?.(project.environmentId) !== false && filter.project?.(project) !== false;
  let matching = open.filter((project) => project.isScratch !== true && isShown(project));
  // "No project" can be the filter too. An assistant started there gets its own folder.
  if (matching.length === 0 && filter.project !== null) matching = open.filter(isShown);
  if (matching.length === 0)
    return { kind: open.some((project) => !project.isScratch) ? "no-match" : "needs-project" };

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
  if (project === undefined) {
    const filtered = filter.environment !== null || filter.project !== null;
    return { kind: filtered ? "filter-unavailable" : "unavailable" };
  }
  const redirected = input.redirect?.(project) ?? project;
  const eligible = candidates.some(
    ({ id, environmentId }) => id === redirected.id && environmentId === redirected.environmentId,
  );
  return { kind: "project", project: eligible ? redirected : project };
}

const PROBLEM_DETAILS = {
  "no-match": msg("No project matches the current filter. Clear the filter or add a project."),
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
