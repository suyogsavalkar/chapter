import { useNavigate } from "@tanstack/react-router";
import { msg, type Msg } from "gt-react";
import { ChartNoAxesColumnIcon, WorkflowIcon } from "lucide-react";
import type { ComponentType } from "react";

import { useIssuesSupported, usePullRequestsSupported } from "../../state/environments";
import { readIssueListPreferences } from "../issue/issueListPreferences";
import { IssueGlyph } from "../issue/issuePresentation";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { readPullRequestListPreferences } from "../pullRequest/pullRequestListPreferences";
import { useWorkflowEnvironmentIds } from "../workflows/useWorkflowEnvironmentIds";

export interface SettingsDestination {
  readonly id: string;
  readonly label: string | Msg;
  readonly icon: ComponentType<{ className?: string }>;
  readonly open: () => void;
}

/**
 * Pages outside Settings that its list links to, as on mobile: usage beside the AI connections it
 * measures, and the developer lists some connected machine can fill.
 */
export function useSettingsDestinations(): {
  readonly usage: SettingsDestination;
  readonly developer: readonly SettingsDestination[];
} {
  const navigate = useNavigate();
  const pullRequests = usePullRequestsSupported();
  const issues = useIssuesSupported();
  const workflows = useWorkflowEnvironmentIds().length > 0;
  return {
    usage: {
      id: "usage",
      label: msg("Usage"),
      icon: ChartNoAxesColumnIcon,
      open: () => void navigate({ to: "/usage" }),
    },
    developer: [
      ...(pullRequests
        ? [
            {
              id: "pull-requests",
              label: msg("Pull requests"),
              icon: PullRequestGlyph.pullRequest,
              open: () =>
                void navigate({ to: "/pull-requests", search: readPullRequestListPreferences() }),
            },
          ]
        : []),
      ...(issues
        ? [
            {
              id: "issues",
              label: msg({ context: "sidebar link to the list of issues" })`Issues`,
              icon: IssueGlyph.issue,
              open: () => void navigate({ to: "/issues", search: readIssueListPreferences() }),
            },
          ]
        : []),
      ...(workflows
        ? [
            {
              id: "workflows",
              label: msg({ context: "sidebar link to the list of workflow runs" })`Workflows`,
              icon: WorkflowIcon,
              open: () => void navigate({ to: "/workflows" }),
            },
          ]
        : []),
    ],
  };
}
