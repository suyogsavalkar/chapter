import { T, useGT } from "gt-react";
import { PlusIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Why no threads are listed, with the way out. */
export function SidebarEmptyState(props: {
  readonly hasProjects: boolean;
  /** A saved filter can hide every project, so it comes before offering to add one. */
  readonly hasEnvironmentFilter: boolean;
  readonly scopedProjectNames: readonly string[];
  readonly hasSettledThreads: boolean;
  readonly onAddProject: () => void;
  readonly onShowAllProjects: () => void;
  readonly onShowAllEnvironments: () => void;
}) {
  const gt = useGT();
  const [scopedProjectName, ...otherScopedNames] = props.scopedProjectNames;
  if (!props.hasProjects && !props.hasEnvironmentFilter && scopedProjectName === undefined)
    return (
      <EmptyState
        action={
          <>
            <PlusIcon className="-mx-0.5 size-3" />
            <T>Add project</T>
          </>
        }
        onAction={props.onAddProject}
      >
        <T>No projects yet</T>
      </EmptyState>
    );
  if (scopedProjectName !== undefined)
    return (
      <EmptyState action={<T>Show all projects</T>} onAction={props.onShowAllProjects}>
        {props.hasSettledThreads
          ? otherScopedNames.length > 0
            ? gt`No active threads in these projects`
            : gt`No active threads in ${{ project: scopedProjectName }}`
          : otherScopedNames.length > 0
            ? gt`No threads in these projects yet`
            : gt`No threads in ${{ project: scopedProjectName }} yet`}
      </EmptyState>
    );
  return (
    <EmptyState action={<T>Show all environments</T>} onAction={props.onShowAllEnvironments}>
      <T>No threads in the selected environments</T>
    </EmptyState>
  );
}

function EmptyState(props: {
  readonly children: ReactNode;
  readonly action: ReactNode;
  readonly onAction: () => void;
}) {
  return (
    <li
      data-thread-selection-safe
      className="flex list-none flex-col items-center gap-2 px-2 py-6 text-center text-xs text-muted-foreground/60"
    >
      <span>{props.children}</span>
      <button
        type="button"
        onClick={props.onAction}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-sidebar-border px-2.5 py-1 text-2xs font-medium text-sidebar-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
      >
        {props.action}
      </button>
    </li>
  );
}
