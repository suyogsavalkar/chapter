import {
  ASSISTANT_HEARTBEAT_LABELS,
  ASSISTANT_HEARTBEAT_OPTIONS,
  type AssistantHeartbeatSchedule,
  buildAssistantHeartbeatUpsertInput,
  findAssistantHeartbeatTask,
  isDedicatedAssistantProject,
  parseHeartbeatPreset,
} from "@t3tools/client-runtime/assistant-brain";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { reportedScheduledRunStatus, type ScheduledTask } from "@t3tools/contracts/scheduledTask";
import { T, useGT, useMessages, Var } from "gt-react";
import { PlayIcon } from "lucide-react";
import { useId, useState } from "react";

import { useClientSettings } from "~/hooks/useSettings";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useEnvironmentScope } from "~/state/session";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";

import { ScheduledRelativeLabel } from "../settings/ScheduledRelativeLabel";
import { scheduleLabel } from "../settings/scheduledTasksSettings.logic";
import { Button } from "../ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { ASSISTANT_CARD_CLASS, AssistantDetailsSection } from "./assistantDetailsLayout";
import { useAssistantBrainRole } from "./useAssistantBrainFolder";

const QUIET = { reportFailure: false } as const;

/** How often an assistant wakes up to work on its own, from the scheduled task that wakes it. */
export function AssistantHeartbeatSection(props: {
  readonly threadRef: ScopedThreadRef;
  readonly thread: EnvironmentThreadShell;
}) {
  const { thread } = props;
  const { environmentId, threadId } = props.threadRef;
  const gt = useGT();
  const m = useMessages();
  const switchId = useId();
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const query = useEnvironmentQuery(
    serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
  );
  const upsert = useOrchestrationCommand(serverEnvironment.upsertScheduledTask, QUIET);
  const setEnabled = useOrchestrationCommand(serverEnvironment.setScheduledTaskEnabled, QUIET);
  const runNow = useOrchestrationCommand(serverEnvironment.runScheduledTaskNow, QUIET);
  const { role, isPending: isRolePending } = useAssistantBrainRole(props.threadRef);
  const [busy, setBusy] = useState(false);

  const task = query.data ? findAssistantHeartbeatTask(query.data.tasks, threadId) : null;
  const ownsBrain =
    isDedicatedAssistantProject(thread.projectId, thread.id) && thread.worktreePath === null;
  if (!ownsBrain && task === null) return null;
  const preset = parseHeartbeatPreset(task);
  const runStatus = task ? reportedScheduledRunStatus(task) : "never";
  // Until the tasks load, a heartbeat that exists would look like none, and a save would replace it.
  // A new one takes its prompt and pace from the role, which can still be loading.
  const disabled = !canOperate || busy || query.data === null || (task === null && isRolePending);

  const showError = (title: string, description: string | null | undefined) =>
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title,
        description: description ?? gt`An error occurred.`,
      }),
    );

  const change = async (request: () => Promise<AtomCommandResult<unknown, unknown>>) => {
    if (disabled) return;
    setBusy(true);
    const result = await request();
    setBusy(false);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      showError(
        gt`Could not change the heartbeat`,
        thrownErrorMessage(squashAtomCommandFailure(result), m),
      );
    }
  };

  /** A null `schedule` starts a new heartbeat at its role's own pace. */
  const start = (schedule: AssistantHeartbeatSchedule | null) =>
    change(() =>
      upsert({
        environmentId,
        input: buildAssistantHeartbeatUpsertInput({
          task,
          thread,
          role,
          schedule,
          enabled: true,
          creationSource: "web",
        }),
      }),
    );

  const toggle = async (enabled: boolean) => {
    if (task) {
      await change(() => setEnabled({ environmentId, input: { id: task.id, enabled } }));
    } else if (enabled) {
      await start(null);
    }
  };

  const pick = async (next: string | null) => {
    const option = ASSISTANT_HEARTBEAT_OPTIONS.find((candidate) => candidate.preset === next);
    if (option === undefined || option.preset === preset) return;
    await (option.schedule === null ? toggle(false) : start(option.schedule));
  };

  const wake = async (heartbeat: ScheduledTask) => {
    if (disabled) return;
    setBusy(true);
    const result = await runNow({ environmentId, input: { id: heartbeat.id } });
    setBusy(false);
    const title = gt`Could not wake ${{ name: thread.title }}`;
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        showError(title, thrownErrorMessage(squashAtomCommandFailure(result), m));
      }
      return;
    }
    // The server answers with the task even when it could not start the run.
    const { lastRunStatus, lastRunError } = result.value.task;
    if (lastRunStatus === "failed") {
      showError(title, lastRunError);
      return;
    }
    toastManager.add({ type: "success", title: gt`Wake-up sent to ${{ name: thread.title }}` });
  };

  const options = [
    ...ASSISTANT_HEARTBEAT_OPTIONS.map((option) => ({
      value: option.preset as string,
      label: m(ASSISTANT_HEARTBEAT_LABELS[option.preset]),
    })),
    ...(preset === null
      ? [{ value: "custom", label: gt({ context: "a heartbeat's own schedule" })`Custom` }]
      : []),
  ];

  return (
    <AssistantDetailsSection label={<T>Active heartbeat</T>}>
      <div className={ASSISTANT_CARD_CLASS}>
        <label htmlFor={switchId} className="flex min-w-0 flex-1 cursor-pointer flex-col">
          <span className="truncate">
            <T>Work on its own</T>
          </span>
          <span className="text-xs text-pretty text-muted-foreground">
            <T>Wakes up regularly to move its goal forward.</T>
          </span>
        </label>
        <Switch
          id={switchId}
          size="sm"
          checked={task?.enabled === true}
          disabled={disabled}
          onCheckedChange={(enabled) => void toggle(enabled)}
        />
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 flex-1">
          <Select
            // A select whose chosen item leaves the list picks its first value, "Off", by itself.
            key={preset === null ? "custom" : "preset"}
            value={preset ?? "custom"}
            items={options}
            disabled={disabled}
            onValueChange={(next) => void pick(next)}
          >
            <SelectTrigger aria-label={gt`How often it wakes up`}>
              <SelectValue />
            </SelectTrigger>
            <SelectPopup>
              {options.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>
        {task && task.schedule.type !== "webhook" ? (
          <Button
            variant="outline"
            disabled={disabled || runStatus === "running" || runStatus === "queued"}
            onClick={() => void wake(task)}
          >
            <PlayIcon />
            <T>Wake now</T>
          </Button>
        ) : null}
      </div>
      <div role="status" className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        {query.data === null ? (
          query.error === null ? null : (
            <p className="text-destructive">
              <T>
                Could not load the heartbeat: <Var>{query.error}</Var>
              </T>
            </p>
          )
        ) : task ? (
          <>
            <p>
              {preset === null ? (
                <>
                  {scheduleLabel(
                    task.schedule,
                    timestampFormat,
                    query.data.timeZone,
                    task.nextRunAt,
                    m,
                  )}
                  {" · "}
                </>
              ) : null}
              <HeartbeatStatus task={task} />
            </p>
            {runStatus === "failed" ? (
              <p className="text-pretty text-destructive wrap-anywhere">
                {task.lastRunError ? (
                  <T>
                    Last wake failed: <Var>{task.lastRunError}</Var>
                  </T>
                ) : (
                  <T>Last wake failed.</T>
                )}
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </AssistantDetailsSection>
  );
}

function HeartbeatStatus({ task }: { readonly task: ScheduledTask }) {
  if (task.blockedByPolicy !== undefined) return task.blockedByPolicy;
  const status = reportedScheduledRunStatus(task);
  if (status === "running") return <T>Running now…</T>;
  if (status === "queued") return <T>Waiting for the current work to finish.</T>;
  if (!task.enabled) return <T context="an assistant's heartbeat">Paused</T>;
  if (task.nextRunAt === null) return <T>No wake-up is scheduled.</T>;
  return (
    <T>
      Next wake <ScheduledRelativeLabel value={task.nextRunAt} />
    </T>
  );
}
