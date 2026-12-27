import { useAtomValue } from "@effect/atom-react";
import {
  ASSISTANT_HEARTBEAT_LABELS,
  ASSISTANT_HEARTBEAT_OPTIONS,
  type AssistantHeartbeatSchedule,
  buildAssistantHeartbeatUpsertInput,
  findAssistantHeartbeatTask,
  parseHeartbeatPreset,
} from "@t3tools/client-runtime/assistant-brain";
import { assistantCoverRole } from "@t3tools/client-runtime/assistant-cover";
import {
  atomCommandFailureMessage,
  type AtomCommandResult,
  isAtomCommandInterrupted,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { reportedScheduledRunStatus, type ScheduledTask } from "@t3tools/contracts/scheduledTask";
import * as Haptics from "expo-haptics";
import { getMessages, msg, useGT, useMessages } from "gt-react-native";
import { useRef, useState } from "react";

import * as Dialog from "../../components/ui/Dialog";
import { ListActionRow } from "../../components/ui/ListActionRow";
import { ListChoiceRow } from "../../components/ui/ListChoiceRow";
import { ListRow } from "../../components/ui/ListRow";
import { ListSection } from "../../components/ui/ListSection";
import { ListToggleRow } from "../../components/ui/ListToggleRow";
import { useNowMinuteMs } from "../../lib/clock";
import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { formatNextScheduledTaskRun } from "../settings/scheduledTaskPresentation";
import { type AssistantFolder, readAssistantRole } from "./assistantBrainFiles";

/** Reports a failure to the user. Returns whether the command succeeded. */
async function settled(
  result: AtomCommandResult<unknown, unknown>,
  title: string,
): Promise<boolean> {
  if (result._tag === "Success") return true;
  if (!isAtomCommandInterrupted(result)) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    const m = await getMessages();
    Dialog.alert(m(title), atomCommandFailureMessage(result, m));
  }
  return false;
}

function useAssistantHeartbeat(
  thread: EnvironmentThreadShell,
  brainFolder: AssistantFolder | null,
) {
  const { environmentId } = thread;
  const live = useEnvironmentQuery(
    serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
  );
  const canOperate = useAtomValue(
    serverEnvironment.upsertScheduledTask.permissionAtom(environmentId),
  );
  const upsert = useAtomCommand(serverEnvironment.upsertScheduledTask, { reportFailure: false });
  const setEnabled = useAtomCommand(serverEnvironment.setScheduledTaskEnabled, {
    reportFailure: false,
  });
  const [changingTo, setChangingTo] = useState<boolean | null>(null);
  const task = findAssistantHeartbeatTask(live.data?.tasks ?? [], thread.id);
  // Until the tasks are known, a save could start over a heartbeat that is already there.
  const canChange = canOperate && live.data !== null && changingTo === null;

  /** Without a `schedule`, keeps the current one, or starts at the pace of the role. */
  const change = async (
    enabled: boolean,
    schedule: AssistantHeartbeatSchedule | null = null,
  ): Promise<boolean> => {
    if (!canChange) return false;
    if (!enabled && !task?.enabled) return true;
    void Haptics.selectionAsync();
    setChangingTo(enabled);
    const save = async () => {
      if (task !== null && schedule === null) {
        return setEnabled({ environmentId, input: { id: task.id, enabled } });
      }
      // Only a new heartbeat takes its prompt and pace from the role, which the name may not say.
      const role = task === null && brainFolder !== null && (await readAssistantRole(brainFolder));
      if (role && role._tag === "Failure") return role;
      return upsert({
        environmentId,
        input: buildAssistantHeartbeatUpsertInput({
          task,
          thread,
          role: (role && role.value) || assistantCoverRole(thread.title),
          schedule,
          enabled,
          creationSource: "mobile",
        }),
      });
    };
    const result = await save();
    setChangingTo(null);
    return settled(result, msg("Could not change heartbeat"));
  };

  return {
    task,
    enabled: changingTo ?? task?.enabled ?? false,
    canOperate,
    canChange,
    problem: live.error ?? undefined,
    change,
  };
}

/** Turns the assistant's own wake-ups on and off, and shows how the last one went. */
export function AssistantHeartbeatSection(props: {
  readonly thread: EnvironmentThreadShell;
  /** Where its `ROLE.md` is. Null for an assistant without a readable folder of its own. */
  readonly brainFolder: AssistantFolder | null;
  readonly onOpenCadence: () => void;
}) {
  const { thread } = props;
  const gt = useGT();
  const m = useMessages();
  const { task, enabled, canOperate, canChange, problem, change } = useAssistantHeartbeat(
    thread,
    props.brainFolder,
  );
  if (props.brainFolder === null && task === null) return null;
  // A paused heartbeat keeps its pace, which the switch above already shows as off.
  const preset = task && parseHeartbeatPreset({ enabled: true, schedule: task.schedule });
  const cadence =
    task === null
      ? m(ASSISTANT_HEARTBEAT_LABELS.off)
      : preset === null
        ? gt({ context: "a schedule that is not one of the presets" })`Custom`
        : m(ASSISTANT_HEARTBEAT_LABELS[preset]);
  return (
    <ListSection separated title={gt`Active heartbeat`} problem={problem}>
      <ListToggleRow
        icon="waveform"
        label={gt`Active heartbeat`}
        description={gt`Wakes up on its own to work toward its goal.`}
        value={enabled}
        disabled={!canChange}
        onValueChange={(next) => void change(next)}
      />
      <ListRow
        icon="clock"
        label={gt({ context: "how often the assistant wakes up" })`Cadence`}
        detail={cadence}
        disabled={!canChange}
        onPress={props.onOpenCadence}
      />
      {task === null || task.schedule.type === "webhook" ? null : (
        <WakeNowRow thread={thread} task={task} canOperate={canOperate} />
      )}
    </ListSection>
  );
}

function WakeNowRow(props: {
  readonly thread: EnvironmentThreadShell;
  readonly task: ScheduledTask;
  readonly canOperate: boolean;
}) {
  const { task } = props;
  const { environmentId } = props.thread;
  const gt = useGT();
  const m = useMessages();
  const now = useNowMinuteMs();
  const runNow = useAtomCommand(serverEnvironment.runScheduledTaskNow, { reportFailure: false });
  const [waking, setWaking] = useState(false);
  // State is too late for the second of two quick taps, and each run messages the assistant.
  const inFlight = useRef(false);
  const status = reportedScheduledRunStatus(task);
  const running = waking || status === "running";
  const pending = running || task.lastRunQueued === true || task.lastRunInProgress === true;

  const wake = async () => {
    if (inFlight.current || pending) return;
    inFlight.current = true;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setWaking(true);
    const result = await runNow({ environmentId, input: { id: task.id } });
    inFlight.current = false;
    setWaking(false);
    const title = msg("Could not wake the assistant");
    if (result._tag === "Failure") {
      await settled(result, title);
      return;
    }
    // The server answers with the task even when it could not start the run.
    const { lastRunStatus, lastRunError } = result.value.task;
    if (lastRunStatus === "failed") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Dialog.alert(m(title), lastRunError ?? m(msg("An error occurred.")));
    }
  };

  const description = running
    ? gt`Running now…`
    : status === "queued"
      ? gt`Waiting for the current turn to finish`
      : !task.enabled
        ? gt({ context: "a heartbeat that is turned off" })`Paused`
        : task.nextRunAt === null
          ? undefined
          : formatNextScheduledTaskRun(task.nextRunAt, now, m);
  const problem =
    task.blockedByPolicy ??
    (running || !task.lastRunError
      ? undefined
      : gt`Last run failed: ${{ error: task.lastRunError }}`);
  return (
    <ListActionRow
      icon="bolt.circle"
      label={gt`Wake now`}
      {...(description !== undefined && { description })}
      problem={problem}
      loading={waking}
      disabled={pending || !props.canOperate}
      onPress={() => void wake()}
    />
  );
}

/** Picks how often the assistant wakes up. */
export function AssistantHeartbeatCadence(props: {
  readonly thread: EnvironmentThreadShell;
  readonly brainFolder: AssistantFolder | null;
  readonly onDone: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { task, canChange, problem, change } = useAssistantHeartbeat(
    props.thread,
    props.brainFolder,
  );
  const selected = parseHeartbeatPreset(task);
  return (
    <ListSection
      separated
      problem={problem}
      footer={gt`Each time it wakes up, the assistant does one piece of work toward its goal. This uses your provider's usage.`}
    >
      {ASSISTANT_HEARTBEAT_OPTIONS.map(({ preset, schedule }) => (
        <ListChoiceRow
          key={preset}
          label={m(ASSISTANT_HEARTBEAT_LABELS[preset])}
          selected={preset === selected}
          disabled={!canChange}
          onPress={() =>
            void (async () => {
              if (preset === selected || (await change(schedule !== null, schedule))) {
                props.onDone();
              }
            })()
          }
        />
      ))}
    </ListSection>
  );
}
