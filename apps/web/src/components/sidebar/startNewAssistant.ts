import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import {
  resolveNewAssistantTarget,
  type NewAssistantFilter,
  type NewAssistantProblem,
} from "@t3tools/client-runtime/state/new-assistant-target";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedProjectRef } from "@t3tools/contracts/environment";

import { openCommandPalette } from "../../commandPaletteBus";
import { readCanCreateAssistant } from "../../lib/newAssistant";
import { openNewAssistantDialog } from "../NewAssistantDialog";

/** The sidebar's one way to start an assistant. Returns what is missing when nothing opened. */
export function startNewAssistant(input: {
  /** Only the one the user picked, once they had a choice. */
  readonly environments: readonly { readonly environmentId: EnvironmentId }[];
  readonly projects: readonly EnvironmentProject[];
  readonly filter: NewAssistantFilter<EnvironmentProject>;
  readonly preferred: readonly (ScopedProjectRef | null | undefined)[];
}): NewAssistantProblem | null {
  const target = resolveNewAssistantTarget({
    ...input,
    canCreate: (project) =>
      readCanCreateAssistant(scopeProjectRef(project.environmentId, project.id)),
  });
  switch (target.kind) {
    case "environments":
      openNewAssistantDialog({ environmentId: target.environments[0].environmentId });
      return null;
    case "project":
      openNewAssistantDialog(scopeProjectRef(target.project.environmentId, target.project.id));
      return null;
    case "needs-project":
      openCommandPalette({ open: "add-project" });
      return null;
    default:
      return target.kind;
  }
}
