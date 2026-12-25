import { workspaceAreaProps } from "../lib/workspaceFocus";
import { T, useGT } from "gt-react";
import {
  BriefcaseBusinessIcon,
  ChevronDownIcon,
  MessageSquareDashedIcon,
  PlusIcon,
} from "lucide-react";

import { openCommandPalette } from "../commandPaletteBus";
import { isElectron } from "../env";
import { useAssistantEnvironments } from "../hooks/useAssistantEnvironments";
import { useScratchProject } from "../hooks/useScratchProject";
import { usePrimaryEnvironmentId } from "../state/environments";
import { openNewAssistantDialog } from "./NewAssistantDialog";
import { Button } from "./ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "./ui/empty";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "./ui/menu";
import { SidebarInset } from "./ui/sidebar";
import { WorkspacePageHeader } from "./WorkspacePageHeader";

/** The assistant stays on the machine it starts on, so a choice of machines is the user's. */
function NewAssistantButton() {
  const gt = useGT();
  const environments = useAssistantEnvironments(null);
  const [only, ...others] = environments;
  if (only === undefined) return null;
  if (others.length === 0) {
    return (
      <Button
        size="sm"
        variant="outline"
        onClick={() => openNewAssistantDialog({ environmentId: only.environmentId })}
      >
        <BriefcaseBusinessIcon className="size-4" />
        <span className="max-w-64 truncate">
          {only.named ? gt`New assistant on ${{ environment: only.label }}` : gt`New assistant`}
        </span>
      </Button>
    );
  }
  return (
    <Menu>
      <MenuTrigger render={<Button size="sm" variant="outline" />}>
        <BriefcaseBusinessIcon className="size-4" />
        <T>New assistant</T>
        <ChevronDownIcon aria-hidden className="size-3 shrink-0" />
      </MenuTrigger>
      <MenuPopup align="start">
        {environments.map(({ environmentId, label }) => (
          <MenuItem key={environmentId} onClick={() => openNewAssistantDialog({ environmentId })}>
            {gt`On ${{ environment: label }}`}
          </MenuItem>
        ))}
      </MenuPopup>
    </Menu>
  );
}

export function NoProjectsHero() {
  const gt = useGT();
  const contentArea = workspaceAreaProps("home", 1, gt`Home`);
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const { scratchEnvironmentId, startScratchThread } = useScratchProject();
  const scratchTargetEnvironmentId = scratchEnvironmentId(primaryEnvironmentId);

  return (
    <SidebarInset
      {...contentArea}
      role="main"
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        {/* The desktop window only moves where CSS opts in, so keep a titlebar strip. */}
        {isElectron ? <WorkspacePageHeader electron /> : null}
        <Empty size="hero" className="flex-1">
          <div className="w-full max-w-lg px-8 py-12">
            <EmptyHeader className="max-w-none">
              <EmptyTitle>
                <T>What should we work on?</T>
              </EmptyTitle>
              <EmptyDescription>
                {scratchTargetEnvironmentId === null
                  ? gt`Add a project to start your first thread.`
                  : gt`Add a project, or start without one.`}
              </EmptyDescription>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => openCommandPalette({ open: "add-project" })}>
                  <PlusIcon className="size-4" />
                  <T>Add project</T>
                </Button>
                <NewAssistantButton />
                {scratchTargetEnvironmentId === null ? null : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void startScratchThread(scratchTargetEnvironmentId)}
                  >
                    <MessageSquareDashedIcon className="size-4" />
                    <T>Start without a project</T>
                  </Button>
                )}
              </div>
            </EmptyHeader>
          </div>
        </Empty>
      </div>
    </SidebarInset>
  );
}
