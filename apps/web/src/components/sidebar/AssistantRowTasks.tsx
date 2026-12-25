import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  deriveAssistantRowTasks,
  type AssistantTaskState,
} from "@t3tools/client-runtime/state/assistant-row";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { T, type Msg, msg, part, plural, useGT, useMessages } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useSideThreadTrigger } from "~/hooks/useSideThreadTrigger";
import { openSideThread } from "~/lib/sideChatPane";
import { textDirection } from "~/textDirection";
import { cn } from "~/lib/utils";
import { useRightPanelStore } from "~/rightPanelStore";
import { useDescendantSubagentShells, useMountedSubagentFamily } from "~/state/entities";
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

/** Opens and closes the list of an assistant's tasks. Draws nothing while no task is known. */
export function AssistantRowTasksToggle(props: {
  readonly threadRef: ScopedThreadRef;
  readonly listId: string;
  readonly expanded: boolean;
  /** Agents running on the assistant's own thread. Some have no thread to list. */
  readonly runningSubagents: number;
  readonly onExpandedChange: (expanded: boolean) => void;
}) {
  const gt = useGT();
  const { tasks, working } = useAssistantRowTasks(props.threadRef);
  const running = Math.max(working, props.runningSubagents);
  if (tasks.length === 0 && running === 0 && !props.expanded) return null;
  const label =
    running > 0
      ? gt`${plural(
          { count: running },
          {
            one: part`${{ count: running }} task running`,
            other: part`${{ count: running }} tasks running`,
          },
        )}`
      : gt`Tasks`;
  return (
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
      {running > 0 ? (
        <>
          <span aria-hidden className="mr-0.5 size-1.5 rounded-full bg-info" />
          <span className="tabular-nums">{running}</span>
        </>
      ) : null}
      <ChevronDownIcon
        aria-hidden
        className={cn("size-3.5 transition-transform", props.expanded && "rotate-180")}
      />
    </InlineButton>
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

/** An assistant's own tasks under its row. A task opens beside the assistant's chat. */
export function AssistantRowTaskList(props: {
  readonly threadRef: ScopedThreadRef;
  readonly listId: string;
  readonly isRouteThread: boolean;
  readonly onThreadActivate: (threadRef: ScopedThreadRef) => void;
}) {
  const { threadRef, onThreadActivate } = props;
  const messages = useMessages();
  const gt = useGT();
  const sideThreadTrigger = useSideThreadTrigger();
  useMountedSubagentFamily(threadRef);
  const { tasks } = useAssistantRowTasks(threadRef);
  const showAssistant = () => {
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
            {...sideThreadTrigger((intent) => {
              const opened = openSideThread({
                threadRef: scopeThreadRef(threadRef.environmentId, task.threadId),
                panelRef: threadRef,
                intent,
                navigate: onThreadActivate,
              });
              if (opened === "panel") showAssistant();
            })}
          >
            <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", state.dot)} />
            <span className="min-w-0 flex-1 truncate" dir={textDirection(task.title)}>
              {task.title}
            </span>
            <span className="shrink-0 text-2xs">{messages(state.label)}</span>
          </TaskRow>
        );
      })}
      <TaskRow
        onClick={() => {
          useRightPanelStore.getState().open(threadRef, "subagents");
          showAssistant();
        }}
      >
        <T>Show all tasks</T>
      </TaskRow>
    </ul>
  );
}
