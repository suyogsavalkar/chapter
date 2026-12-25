import {
  type assistantTaskHint,
  deriveAssistantRowTasks,
  type AssistantTaskState,
} from "@t3tools/client-runtime/state/assistant-row";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { T, type Msg, msg, part, plural, useGT, useMessages } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";

import { textDirection } from "~/textDirection";
import { cn } from "~/lib/utils";
import { useRightPanelStore } from "~/rightPanelStore";
import { useDescendantSubagentShells, useMountedSubagentFamily } from "~/state/entities";
import { isThreadPoppedOut } from "~/threadPopoutStore";
import { InlineButton } from "../ui/button";

const TASK_STATES = {
  working: { label: msg({ context: "agent status" })`Working`, dot: "bg-info" },
  "needs-user": { label: msg({ context: "agent status" })`Needs you`, dot: "bg-warning" },
  failed: { label: msg({ context: "agent status" })`Failed`, dot: "bg-destructive" },
  stopped: { label: msg({ context: "agent status" })`Stopped`, dot: "bg-muted-foreground/45" },
  done: { label: msg({ context: "agent status" })`Done`, dot: "bg-success" },
} satisfies Record<AssistantTaskState, { label: string | Msg; dot: string }>;

function useAssistantRowTasks(threadRef: ScopedThreadRef) {
  return deriveAssistantRowTasks(threadRef.threadId, useDescendantSubagentShells(threadRef));
}

/**
 * Opens and closes the list of an assistant's tasks. While tasks are only possible it waits for the
 * row's hover or focus, since finding out takes a read per assistant.
 */
export function AssistantRowTasksToggle(props: {
  readonly threadRef: ScopedThreadRef;
  readonly listId: string;
  readonly expanded: boolean;
  /** Agents running on the assistant's own thread. Some have no thread to list. */
  readonly runningSubagents: number;
  readonly hint: ReturnType<typeof assistantTaskHint>;
  readonly onExpandedChange: (expanded: boolean) => void;
}) {
  const gt = useGT();
  const { tasks, working } = useAssistantRowTasks(props.threadRef);
  const active = Math.max(working, props.runningSubagents);
  const known = tasks.length > 0 || props.hint === "known" || props.expanded;
  if (!known && props.hint === "none") return null;
  const label =
    active > 0
      ? gt`${plural(
          { count: active },
          {
            one: part`${{ count: active }} active task`,
            other: part`${{ count: active }} active tasks`,
          },
        )}`
      : gt`Tasks`;
  return (
    <span
      className={cn(
        "inline-flex shrink-0",
        !known &&
          "opacity-0 group-any-hover/sidebar-row:opacity-100 group-focus-visible/sidebar-row:opacity-100 has-[:focus-visible]:opacity-100 any-pointer-coarse:opacity-100",
      )}
    >
      <InlineButton
        tone="muted"
        aria-label={label}
        aria-expanded={props.expanded}
        aria-controls={props.expanded ? props.listId : undefined}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          props.onExpandedChange(!props.expanded);
        }}
      >
        {active > 0 ? (
          <>
            <span aria-hidden className="mr-0.5 size-1.5 rounded-full bg-info" />
            <span className="tabular-nums">{active}</span>
          </>
        ) : null}
        <ChevronDownIcon
          aria-hidden
          className={cn("size-3.5 transition-transform", props.expanded && "rotate-180")}
        />
      </InlineButton>
    </span>
  );
}

function TaskRow(props: { readonly children: ReactNode } & React.ComponentProps<"button">) {
  return (
    <li>
      <button
        type="button"
        {...props}
        className="flex h-7 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-start text-secondary-label text-xs outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      />
    </li>
  );
}

/** An assistant's own tasks under its row. They open in its right panel, whatever the setting for
    subagents says, so the assistant stays in the main view. */
export function AssistantRowTaskList(props: {
  readonly threadRef: ScopedThreadRef;
  readonly listId: string;
  readonly isRouteThread: boolean;
  readonly onThreadActivate: (threadRef: ScopedThreadRef) => void;
}) {
  const { threadRef, onThreadActivate } = props;
  const messages = useMessages();
  const gt = useGT();
  useMountedSubagentFamily(threadRef);
  const { tasks } = useAssistantRowTasks(threadRef);
  const openBeside = (open: (panel: ReturnType<typeof useRightPanelStore.getState>) => void) => {
    open(useRightPanelStore.getState());
    if (!props.isRouteThread) onThreadActivate(threadRef);
  };
  return (
    <ul
      id={props.listId}
      aria-label={gt`Tasks`}
      // Lines up under the middle of the 36px avatar.
      className="ms-[calc(var(--sidebar-row-content-inset)+--spacing(4.5))] border-s border-sidebar-border ps-2"
      onPointerDown={(event) => event.stopPropagation()}
    >
      {tasks.map((task) => {
        const state = TASK_STATES[task.state];
        return (
          <TaskRow
            key={task.threadId}
            onClick={() =>
              openBeside((panel) => {
                // A popped-out chat's panel hides other conversations, but still lists tasks.
                if (isThreadPoppedOut(threadRef)) panel.open(threadRef, "subagents");
                else panel.openThread(threadRef, task.threadId);
              })
            }
          >
            <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", state.dot)} />
            <span className="min-w-0 flex-1 truncate" dir={textDirection(task.title)}>
              {task.title}
            </span>
            <span className="shrink-0 text-2xs">{messages(state.label)}</span>
          </TaskRow>
        );
      })}
      <TaskRow onClick={() => openBeside((panel) => panel.open(threadRef, "subagents"))}>
        {tasks.length > 0 ? <T>Show all tasks</T> : <T>View tasks</T>}
      </TaskRow>
    </ul>
  );
}
