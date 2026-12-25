import type { ScopedProjectRef } from "@t3tools/contracts/environment";

import type { EnvironmentProject } from "./models.ts";

/** What the list's New assistant action can do right now. */
export type NewAssistantTarget<P> =
  | { readonly kind: "project"; readonly project: P }
  /** There is no project to work in yet, so the action starts by adding one. */
  | { readonly kind: "needs-project" }
  /** Projects exist, but none can take an assistant from this connection. */
  | { readonly kind: "unavailable" };

/**
 * An assistant needs a project to work in, but the list's action names none. Takes the first
 * preferred project that can hold one, then the first of `projects`.
 */
export function resolveNewAssistantTarget<
  P extends Pick<EnvironmentProject, "archivedAt" | "environmentId" | "id" | "isScratch">,
>(input: {
  readonly projects: readonly P[];
  readonly preferred: readonly (ScopedProjectRef | null | undefined)[];
  readonly canCreate: (project: P) => boolean;
}): NewAssistantTarget<P> {
  const usable = input.projects.filter(
    (project) => project.archivedAt == null && project.isScratch !== true,
  );
  if (usable.length === 0) return { kind: "needs-project" };
  for (const ref of input.preferred) {
    const project = usable.find(
      (candidate) =>
        candidate.id === ref?.projectId && candidate.environmentId === ref.environmentId,
    );
    if (project && input.canCreate(project)) return { kind: "project", project };
  }
  const project = usable.find(input.canCreate);
  return project ? { kind: "project", project } : { kind: "unavailable" };
}
