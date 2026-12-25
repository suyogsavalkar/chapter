import { useAtomValue } from "@effect/atom-react";
import { msg } from "gt-react-native";

import { issuesSupportedAtom, pullRequestsSupportedAtom } from "../../../state/presentation";
import { environmentServerConfigsAtom } from "../../../state/server";
import type { WorkspaceTab } from "./workspace-tabs-state";

export const DEVELOPER_DESTINATION_TITLES = {
  pullRequests: msg("Pull requests"),
  issues: msg({ context: "screen title, list of issues" })`Issues`,
  workflows: msg({ context: "navigation tab, durable workflow runs" })`Workflows`,
} as const satisfies Partial<Record<WorkspaceTab, unknown>>;

export type DeveloperDestination = keyof typeof DEVELOPER_DESTINATION_TITLES;

/** The developer lists some known server can fill, whether or not the tab bar shows them. */
export function useDeveloperDestinations(): readonly DeveloperDestination[] {
  const pullRequests = useAtomValue(pullRequestsSupportedAtom);
  const issues = useAtomValue(issuesSupportedAtom);
  // Selected here, so a provider status push does not re-render the callers.
  const workflows = useAtomValue(environmentServerConfigsAtom, (configs) =>
    [...configs.values()].some((config) => config.settings.workflowsEnabled === true),
  );
  return [
    ...(pullRequests ? (["pullRequests"] as const) : []),
    ...(issues ? (["issues"] as const) : []),
    ...(workflows ? (["workflows"] as const) : []),
  ];
}
