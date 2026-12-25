import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Atom from "effect/reactivity/Atom";
import { useState } from "react";

import { useClientSettings, useClientSettingsHydrationStatus } from "../hooks/useSettings";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { readProjects, readThreadShells } from "../state/entities";
import { usePrimaryEnvironmentId } from "../state/environments";
import { primaryServerConfigAtom, primaryServerWelcomeAtom } from "../state/server";
import { allEnvironmentShellsBootstrappedAtom, expectsPrimaryEnvironment } from "../state/shell";
import {
  isFirstRunWorkspaceProvenanceAuthoritative,
  isFreshFirstRunWorkspace,
  withoutDraftAssistant,
} from "./firstRun.logic";
import { readFirstAssistantDraft } from "./useFirstAssistantDraft";

const workspaceKnownAtom = Atom.make((get) => {
  const welcome = get(primaryServerWelcomeAtom);
  return (
    get(allEnvironmentShellsBootstrappedAtom) &&
    get(primaryServerConfigAtom) !== null &&
    isFirstRunWorkspaceProvenanceAuthoritative({
      welcomeReceived: welcome !== null,
      bootstrapStatus: welcome?.bootstrapStatus ?? null,
    })
  );
}).pipe(Atom.withLabel("web-onboarding-workspace-known"));

function readIsFirstRun(environmentId: EnvironmentId) {
  const config = appAtomRegistry.get(primaryServerConfigAtom);
  const welcome = appAtomRegistry.get(primaryServerWelcomeAtom);
  return isFreshFirstRunWorkspace({
    primaryEnvironmentId: config?.environment.environmentId ?? null,
    serverCwd: config?.cwd ?? null,
    bootstrapProjectId: welcome?.bootstrapProjectId,
    bootstrapThreadId: welcome?.bootstrapThreadId,
    bootstrapProjectCreated: welcome?.bootstrapProjectCreated,
    bootstrapThreadCreated: welcome?.bootstrapThreadCreated,
    ...withoutDraftAssistant(
      { projects: readProjects(), threads: readThreadShells() },
      readFirstAssistantDraft(environmentId)?.threadId ?? null,
    ),
  });
}

/**
 * Whether /welcome shows the first-run steps, by the same facts as `FirstRunGate`, which does not
 * cover that route. Null until they are known. Decided once: finishing the steps marks setup done,
 * and that must not swap in the Welcome page.
 */
export function useFirstRunSteps(environmentId: EnvironmentId | null): boolean | null {
  const settingsStatus = useClientSettingsHydrationStatus();
  const onboardingDone = useClientSettings((settings) => settings.onboardingCompletedAt) !== null;
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const workspaceKnown = useAtomValue(workspaceKnownAtom);
  const [steps, setSteps] = useState<boolean | null>(null);

  const decide = () => {
    if (settingsStatus === "pending") return null;
    // A client without a computer of its own never gets the steps, as in the gate.
    if (settingsStatus !== "ready" || onboardingDone || !expectsPrimaryEnvironment()) return false;
    if (environmentId === null || primaryEnvironmentId === null) return null;
    if (workspaceKnown) return readIsFirstRun(environmentId);
    // The steps store a draft as they open, so after a reload they need not wait for the server.
    return readFirstAssistantDraft(environmentId) === null ? null : true;
  };
  if (steps === null) {
    const decided = decide();
    if (decided !== null) setSteps(decided);
  }
  return steps;
}
