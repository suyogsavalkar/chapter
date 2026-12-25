import { FirstAssistantDraft } from "@t3tools/client-runtime/first-assistant";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import * as Atom from "effect/reactivity/Atom";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as SecureStore from "expo-secure-store";

import { whenProtectedDataAvailable } from "../../lib/protectedData";
import { uuidv4 } from "../../lib/uuid";
import { appAtomRegistry } from "../../state/atom-registry";

const storageKey = "chapter.first-assistant.v1";

const PendingFirstAssistant = Schema.Struct({
  ...FirstAssistantDraft.fields,
  // Fixed once the user moves on to naming, so a retry goes to the same computer.
  environmentId: Schema.NullOr(EnvironmentId),
});
export type PendingFirstAssistant = typeof PendingFirstAssistant.Type;

const Stored = Schema.fromJsonString(PendingFirstAssistant);
const decode = Schema.decodeUnknownOption(Stored);
const encode = Schema.encodeSync(Stored);

/** Set from the first connection until the assistant exists, the user skips, or they turn out not to be new. */
export const firstAssistantAtom = Atom.make<PendingFirstAssistant | null>(null).pipe(
  Atom.keepAlive,
  Atom.withLabel("mobile:first-assistant"),
);

// In order, so an older write never lands after a newer one or after a clear.
let queue = Promise.resolve();
function inOrder(work: () => Promise<void>): Promise<void> {
  queue = queue
    .then(whenProtectedDataAvailable)
    .then(work)
    .catch((error: unknown) => {
      console.warn("[onboarding] could not read or store the first assistant", error);
    });
  return queue;
}

let clears = 0;

export function loadFirstAssistant(): Promise<void> {
  const clearsBefore = clears;
  return inOrder(async () => {
    const raw = await SecureStore.getItemAsync(storageKey);
    // A sign-out during the read already cleared what it returned.
    if (raw === null || clears !== clearsBefore) return;
    if (appAtomRegistry.get(firstAssistantAtom) !== null) return;
    appAtomRegistry.set(firstAssistantAtom, Option.getOrNull(decode(raw)));
  });
}

/** Changes what is shown now; `storeFirstAssistant` keeps it across a restart. */
export function updateFirstAssistant(change: Partial<Omit<PendingFirstAssistant, "threadId">>) {
  appAtomRegistry.update(firstAssistantAtom, (current) =>
    current === null ? null : { ...current, ...change },
  );
}

export function storeFirstAssistant(): Promise<void> {
  const current = appAtomRegistry.get(firstAssistantAtom);
  if (current === null) return Promise.resolve();
  return inOrder(() => SecureStore.setItemAsync(storageKey, encode(current)));
}

export function requestFirstAssistant(): void {
  if (appAtomRegistry.get(firstAssistantAtom) !== null) return;
  appAtomRegistry.set(firstAssistantAtom, {
    threadId: ThreadId.make(uuidv4()),
    environmentId: null,
    name: "",
    openStep: "connect",
  });
  void storeFirstAssistant();
}

export function clearFirstAssistant(): void {
  clears += 1;
  appAtomRegistry.set(firstAssistantAtom, null);
  void inOrder(() => SecureStore.deleteItemAsync(storageKey));
}
