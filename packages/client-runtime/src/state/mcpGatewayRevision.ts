import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import * as Atom from "effect/reactivity/Atom";
import type * as AtomRegistry from "effect/reactivity/AtomRegistry";

/**
 * Bumped after an environment's MCP gateway sign-in changes, which settings don't record, from
 * Settings or from a thread's Sign in card alike. Queries that show sign-in state or icons read it.
 */
export const mcpGatewayRevision = Atom.family((_environmentId: EnvironmentId) =>
  Atom.make(0).pipe(Atom.keepAlive),
);

export const bumpMcpGatewayRevision = (
  registry: AtomRegistry.AtomRegistry,
  environmentId: EnvironmentId,
) => registry.update(mcpGatewayRevision(environmentId), (count) => count + 1);

// The environment's time of the last sign-in to a server in a thread, until the app reloads.
const mcpSignedInAtFamily = Atom.family((_key: string) =>
  Atom.make<number | null>(null).pipe(Atom.keepAlive),
);
const mcpSignInKey = (
  environmentId: EnvironmentId,
  input: { readonly threadId: ThreadId; readonly server: string },
) => JSON.stringify([environmentId, input.threadId, input.server]);
export const markMcpSignedIn = (
  registry: AtomRegistry.AtomRegistry,
  environmentId: EnvironmentId,
  input: { readonly threadId: ThreadId; readonly server: string },
  signedInAt: string,
) =>
  registry.update(mcpSignedInAtFamily(mcpSignInKey(environmentId, input)), (current) =>
    Math.max(current ?? 0, Date.parse(signedInAt)),
  );
const mcpNoticeSignedInFamily = Atom.family((key: string) => {
  const [signInKey, noticeAt] = JSON.parse(key) as [string, number];
  // A notice newer than the sign-in means the server needs one again.
  return Atom.make((get) => {
    const signedInAt = get(mcpSignedInAtFamily(signInKey));
    return signedInAt !== null && noticeAt <= signedInAt;
  });
});
/** Whether a sign-in notice, by its environment time, came before the server was signed in. */
export const mcpSignedInAtom = (
  environmentId: EnvironmentId,
  input: { readonly threadId: ThreadId; readonly server: string; readonly noticeAt: number },
) => mcpNoticeSignedInFamily(JSON.stringify([mcpSignInKey(environmentId, input), input.noticeAt]));
