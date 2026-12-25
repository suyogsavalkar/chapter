import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import {
  resolveNewAssistantTarget,
  type NewAssistantProblem,
} from "@t3tools/client-runtime/state/new-assistant-target";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { ScopedProjectRef } from "@t3tools/contracts/environment";

import { openCommandPalette } from "../../commandPaletteBus";
import { readCanCreateAssistant } from "../../lib/newAssistant";
import { openNewAssistantDialog } from "../NewAssistantDialog";

/**
 * The sidebar's one way to start an assistant. It picks the project the assistant works in; once
 * an assistant needs none, this becomes a plain call. Returns what is missing when nothing opened.
 */
export function startNewAssistant(input: {
  readonly projects: readonly EnvironmentProject[];
  readonly inFilter: ((project: EnvironmentProject) => boolean) | null;
  readonly preferred: readonly (ScopedProjectRef | null | undefined)[];
}): NewAssistantProblem | null {
  const target = resolveNewAssistantTarget({
    ...input,
    canCreate: (project) =>
      readCanCreateAssistant(scopeProjectRef(project.environmentId, project.id)),
  });
  switch (target.kind) {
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
