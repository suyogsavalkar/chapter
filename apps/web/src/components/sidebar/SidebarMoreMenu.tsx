import { useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { EllipsisIcon, WorkflowIcon } from "lucide-react";

import { useHiddenNavigationEntries } from "../../hooks/useHiddenNavigationEntries";
import { useIssuesSupported, usePullRequestsSupported } from "../../state/environments";
import { readIssueListPreferences } from "../issue/issueListPreferences";
import { IssueGlyph } from "../issue/issuePresentation";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { readPullRequestListPreferences } from "../pullRequest/pullRequestListPreferences";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { SidebarMenuButton, SidebarMenuItem } from "../ui/sidebar";
import { useWorkflowEnvironmentIds } from "../workflows/useWorkflowEnvironmentIds";

/**
 * Developer destinations, one press away instead of in the footer. Entries the user turned off
 * stay out, and with nothing to offer there is no button.
 */
export function SidebarMoreMenu({ onNavigate }: { readonly onNavigate: () => void }) {
  const gt = useGT();
  const navigate = useNavigate();
  const [hiddenEntries] = useHiddenNavigationEntries();
  const showPullRequests = usePullRequestsSupported() && !hiddenEntries.includes("pullRequests");
  const showIssues = useIssuesSupported() && !hiddenEntries.includes("issues");
  const showWorkflows = useWorkflowEnvironmentIds().length > 0;
  if (!showPullRequests && !showIssues && !showWorkflows) return null;
  const label = gt({ context: "opens a menu of less common destinations" })`More`;
  return (
    // Shrinks only when the footer row runs out of room.
    <SidebarMenuItem className="min-w-0 *:max-w-full">
      <Menu>
        <SharedTooltipTrigger
          render={<MenuTrigger render={<SidebarMenuButton aria-label={label} size="icon" />} />}
          label={label}
        >
          <EllipsisIcon />
        </SharedTooltipTrigger>
        <MenuPopup side="top" align="start">
          {showPullRequests ? (
            <MenuItem
              onClick={() => {
                onNavigate();
                void navigate({ to: "/pull-requests", search: readPullRequestListPreferences() });
              }}
            >
              <PullRequestGlyph.pullRequest />
              <T>Pull requests</T>
            </MenuItem>
          ) : null}
          {showIssues ? (
            <MenuItem
              onClick={() => {
                onNavigate();
                void navigate({ to: "/issues", search: readIssueListPreferences() });
              }}
            >
              <IssueGlyph.issue />
              {gt({ context: "sidebar link to the list of issues" })`Issues`}
            </MenuItem>
          ) : null}
          {showWorkflows ? (
            <MenuItem
              onClick={() => {
                onNavigate();
                void navigate({ to: "/workflows" });
              }}
            >
              <WorkflowIcon />
              {gt({ context: "sidebar link to the list of workflow runs" })`Workflows`}
            </MenuItem>
          ) : null}
        </MenuPopup>
      </Menu>
    </SidebarMenuItem>
  );
}
