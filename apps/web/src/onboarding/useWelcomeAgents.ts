import { useAtomValue } from "@effect/atom-react";
import { AgentSessionSource } from "@t3tools/contracts/agentSessions";
import { type EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { isManagedDriverAllowed } from "@t3tools/contracts/managedPolicy";
import type { ServerConfig, ServerProvider } from "@t3tools/contracts/server";
import { resolveProviderInstanceDisplayName as agentName } from "@t3tools/client-runtime/state/provider-instance-display";
import { subscriptionReadiness } from "@t3tools/client-runtime/state/subscription-readiness";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Atom from "effect/reactivity/Atom";
import { groupWelcomeAgents } from "./welcomePage.logic";
import { environmentProvidersIgnoringCheckedAtAtom, serverEnvironment } from "../state/server";

export type WelcomeServerConfig = Pick<ServerConfig, "environment" | "managedPolicy" | "settings">;

const welcomeServerConfigAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get): WelcomeServerConfig | null => {
    const config = get(serverEnvironment.configValueAtom(environmentId));
    if (config === null) return null;
    const previous = Option.getOrNull(get.self<WelcomeServerConfig | null>());
    if (
      previous !== null &&
      previous.environment === config.environment &&
      previous.managedPolicy === config.managedPolicy &&
      previous.settings === config.settings
    ) {
      return previous;
    }
    return {
      environment: config.environment,
      settings: config.settings,
      ...(config.managedPolicy !== undefined ? { managedPolicy: config.managedPolicy } : {}),
    };
  }).pipe(Atom.withLabel(`web-welcome-server-config:${environmentId}`)),
);

// Shared by the page (to enable Start) and the agents section, so both agree on what is ready.
export function useWelcomeAgents(environmentId: EnvironmentId) {
  const providers = useAtomValue(environmentProvidersIgnoringCheckedAtAtom(environmentId));
  const serverConfig = useAtomValue(welcomeServerConfigAtom(environmentId));
  const managedPolicy = serverConfig?.managedPolicy;
  const isAllowed = (provider: ServerProvider) =>
    isManagedDriverAllowed(managedPolicy, provider.driver);
  return {
    providers,
    serverConfig,
    subscription: subscriptionReadiness(providers?.filter(isAllowed), serverConfig?.settings),
    ...groupWelcomeAgents(providers, serverConfig?.settings, agentName, isAllowed),
  };
}

export const isImportSource = Schema.is(AgentSessionSource);
