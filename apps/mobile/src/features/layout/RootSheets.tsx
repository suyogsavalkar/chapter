import { useAtomValue } from "@effect/atom-react";
import * as Atom from "effect/reactivity/Atom";
import { useEffect, useState } from "react";

import { appAtomRegistry } from "../../state/atom-registry";
import { NewAssistantSheetHost } from "../assistants/NewAssistantModal";
import { AccountSheetHost } from "./account-presentation";

const hostLayersAtom = Atom.make<readonly object[]>([]).pipe(Atom.keepAlive);

/**
 * The sheets that open from anywhere. Mounted at the app root and in each full-screen modal screen.
 * A sheet presents from the topmost controller in its host's window, and a full-screen modal takes
 * the screens under it out of the window, so the most recently mounted host presents them.
 */
export function RootSheets() {
  const [layer] = useState(() => ({}));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers this host as a presentation layer while it is mounted
  useEffect(() => {
    appAtomRegistry.update(hostLayersAtom, (layers) => [...layers, layer]);
    return () =>
      appAtomRegistry.update(hostLayersAtom, (layers) => layers.filter((l) => l !== layer));
  }, [layer]);
  const presents = useAtomValue(hostLayersAtom).at(-1) === layer;
  if (!presents) return null;
  return (
    <>
      <AccountSheetHost />
      <NewAssistantSheetHost />
    </>
  );
}
