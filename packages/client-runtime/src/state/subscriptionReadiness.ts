import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { isManagedDriverAllowed } from "@t3tools/contracts/managedPolicy";
import {
  isProviderAvailable,
  type ServerConfig,
  type ServerProvider,
} from "@t3tools/contracts/server";
import {
  resolveProjectProviderInstanceEnabled,
  type ServerSettings,
} from "@t3tools/contracts/settings";

import { isProviderCheckPending } from "./providerInstanceDisplay.ts";

const ACP_REGISTRY_DRIVER = ProviderDriverKind.make("acpRegistry");
// Dev servers register this free agent (see ProviderInstanceRegistryHydration.ts). It is always
// ready, so it would tell a new machine it is set up.
const DEV_REPLAY_INSTANCE_ID = ProviderInstanceId.make("devReplay");

export type SubscriptionComputerSettings = Pick<
  ServerSettings,
  "providerInstances" | "projectSettingsOverrides"
>;

export function getOnboardingProviderState(provider: ServerProvider | undefined) {
  if (provider === undefined) return "checking";
  if (!provider.enabled || provider.status === "disabled") return "disabled";
  if (isProviderCheckPending(provider)) return "checking";
  if (!provider.installed) return "install";
  if (provider.auth.status === "unauthenticated") return "signIn";
  if (provider.status === "ready") return "ready";
  return "attention";
}

/**
 * An agent's state for new threads on this computer. The server also lists agents that only some
 * projects turn on, lists an agent it could not load as off, which Turn on cannot fix, and can pass
 * a CLI whose version it knows is broken.
 */
export function welcomeAgentState(
  provider: ServerProvider,
  settings: SubscriptionComputerSettings | null | undefined,
) {
  if (!isProviderAvailable(provider)) return "attention";
  if (settings && !resolveProjectProviderInstanceEnabled(settings, null, provider.instanceId)) {
    return "disabled";
  }
  const state = getOnboardingProviderState(provider);
  if (state === "ready" && provider.compatibilityAdvisory?.status === "broken") return "attention";
  // An ACP agent that is not prepared reports the same fields as one still being checked.
  return state === "checking" && provider.driver === ACP_REGISTRY_DRIVER ? "attention" : state;
}

export type WelcomeAgentState = ReturnType<typeof welcomeAgentState>;

export const isDevReplayAgent = (provider: Pick<ServerProvider, "instanceId">) =>
  provider.instanceId === DEV_REPLAY_INSTANCE_ID;

/** The providers a first assistant may run on: the ones `subscriptionReadiness` calls ready. */
export function readySubscriptions(
  config: Pick<ServerConfig, "providers" | "settings" | "managedPolicy">,
): ReadonlyArray<ServerProvider> {
  return config.providers.filter(
    (provider) =>
      !isDevReplayAgent(provider) &&
      isManagedDriverAllowed(config.managedPolicy, provider.driver) &&
      welcomeAgentState(provider, config.settings) === "ready",
  );
}

/**
 * Whether a computer has an AI subscription to work with. `providers` is null until the computer
 * reports them. One ready subscription is enough, even while others are still being checked.
 */
export function subscriptionReadiness(
  providers: ReadonlyArray<ServerProvider> | null | undefined,
  settings: SubscriptionComputerSettings | null | undefined,
): "checking" | "signIn" | "needed" | "ready" {
  if (providers == null) return "checking";
  const states = providers
    .filter((provider) => !isDevReplayAgent(provider))
    .map((provider) => welcomeAgentState(provider, settings));
  if (states.includes("ready")) return "ready";
  if (states.includes("checking")) return "checking";
  return states.includes("signIn") ? "signIn" : "needed";
}
