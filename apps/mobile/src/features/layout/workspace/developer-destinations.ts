import { useAtomValue } from "@effect/atom-react";
import { msg } from "gt-react-native";

import { environmentServerConfigsAtom } from "../../../state/server";
import type { WorkspaceTab } from "./workspace-tabs-state";

export const DEVELOPER_DESTINATION_TITLES = {
  pullRequests: msg("Pull requests"),
  issues: msg({ context: "screen title, list of issues" })`Issues`,
  workflows: msg({ context: "navigation tab, durable workflow runs" })`Workflows`,
} as const satisfies Partial<Record<WorkspaceTab, unknown>>;

export type DeveloperDestination = keyof typeof DEVELOPER_DESTINATION_TITLES;

/** The developer lists some connected server can fill, whether or not the tab bar shows them. */
export function useDeveloperDestinations(): readonly DeveloperDestination[] {
  // Selected one by one, so a provider status push does not re-render the callers.
  const pullRequests = useAtomValue(environmentServerConfigsAtom, (configs) =>
    [...configs.values()].some((config) => config.environment.capabilities.pullRequests === true),
  );
  const issues = useAtomValue(environmentServerConfigsAtom, (configs) =>
    [...configs.values()].some((config) => config.environment.capabilities.issues === true),
  );
  const workflows = useAtomValue(environmentServerConfigsAtom, (configs) =>
    [...configs.values()].some((config) => config.settings.workflowsEnabled === true),
  );
  return [
    ...(pullRequests ? (["pullRequests"] as const) : []),
    ...(issues ? (["issues"] as const) : []),
    ...(workflows ? (["workflows"] as const) : []),
  ];
}
