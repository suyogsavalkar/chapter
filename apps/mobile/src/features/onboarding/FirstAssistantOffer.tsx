import { useAtomValue } from "@effect/atom-react";
import { firstAssistantOffer } from "@t3tools/client-runtime/first-run-steps";
import * as Atom from "effect/reactivity/Atom";
import { useEffect, useRef } from "react";

import { rootNavigationRef, whenRootNavigationReady } from "../../lib/rootNavigation";
import { environmentProjects } from "../../state/projects";
import { environmentShell } from "../../state/shell";
import { environmentThreadShells } from "../../state/threads";
import { workspaceConnections, workspaceStateAtom } from "../../state/workspace";
import { accountSheetPresentedAtom } from "../layout/account-presentation";
import { clearFirstAssistant, firstAssistantAtom, loadFirstAssistant } from "./firstAssistantStore";

// Longer than Chapter Connect setup waits after a sign-in, so its sheet goes first.
const OFFER_DELAY_MS = 900;

const offerAtom = Atom.make((get) =>
  get(firstAssistantAtom) === null
    ? "none"
    : firstAssistantOffer({
        workspace: get(workspaceStateAtom),
        allListed: get(workspaceConnections.environmentsAtom).every(
          ({ isEnabled, environmentId }) =>
            !isEnabled || get(environmentShell.hasSnapshotAtom(environmentId)),
        ),
        threadCount: get(environmentThreadShells.threadShellsAtom).length,
        projectCount: get(environmentProjects.projectsAtom).length,
      }),
).pipe(Atom.withLabel("mobile:first-assistant-offer"));

/** Opens the last setup steps from Home once Welcome has connected a computer with no threads. */
export function FirstAssistantOffer() {
  const offer = useAtomValue(offerAtom);
  const accountPresented = useAtomValue(accountSheetPresentedAtom);
  // Leaving the screen without skipping brings it back on the next launch, not right away.
  const opened = useRef(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the stored request once; a restart during setup resumes it
  useEffect(() => {
    void loadFirstAssistant();
  }, []);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- connections and navigation settle outside React; the screen opens only over a bare Home
  useEffect(() => {
    if (offer === "none") opened.current = false;
    if (opened.current) return;
    if (offer === "drop") clearFirstAssistant();
    if (offer !== "offer" || accountPresented) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    const open = () => {
      const routes = rootNavigationRef.getRootState()?.routes;
      if (opened.current || routes?.length !== 1 || routes[0]?.name !== "Home") return;
      opened.current = true;
      rootNavigationRef.navigate("FirstAssistant");
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(open, OFFER_DELAY_MS);
    };
    whenRootNavigationReady(() => {
      if (cancelled) return;
      schedule();
      unsubscribe = rootNavigationRef.addListener("state", schedule);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      unsubscribe?.();
    };
  }, [accountPresented, offer]);

  return null;
}
