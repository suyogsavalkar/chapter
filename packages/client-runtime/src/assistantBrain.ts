import type { ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ExecutionEnvironmentCapabilities } from "@t3tools/contracts/environment";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { ProviderInteractionMode, RuntimeMode } from "@t3tools/contracts/providerPolicy";
import type { ScheduledTask, ScheduledTaskUpsertInput } from "@t3tools/contracts/scheduledTask";
import {
  ASSISTANT_ROLE_PROFILES,
  type AssistantBrainFileKey,
  assistantHeartbeatCommandId,
  type AssistantHeartbeatPreset,
  type AssistantHeartbeatSchedule,
  assistantHeartbeatTitle,
  buildAssistantHeartbeatPrompt,
  isAssistantHeartbeatTask,
} from "@t3tools/shared/assistant-brain";
import type { AssistantCoverRole } from "@t3tools/shared/assistantCover";
import { msg, type Msg } from "gt-i18n";

export {
  ASSISTANT_BRAIN_FILES,
  ASSISTANT_HEARTBEAT_OPTIONS,
  ASSISTANT_ROLE_PROFILES,
  assistantHeartbeatTitle,
  buildAssistantHeartbeatPrompt,
  isAssistantHeartbeatTask,
  parseHeartbeatPreset,
  seedAssistantBrainFiles,
} from "@t3tools/shared/assistant-brain";
export type {
  AssistantBrainFileKey,
  AssistantBrainFileName,
  AssistantHeartbeatPreset,
  AssistantHeartbeatSchedule,
} from "@t3tools/shared/assistant-brain";

type BrainLabel = string | Msg;

/** Whether a server gives new assistants their files and a heartbeat. Others drop the fields. */
export const canUseAssistantBrain = (
  capabilities: Pick<ExecutionEnvironmentCapabilities, "assistantBrain"> | null | undefined,
): boolean => capabilities?.assistantBrain === true;

export const ASSISTANT_BRAIN_FILE_LABELS: Record<AssistantBrainFileKey, BrainLabel> = {
  role: msg("Role & permissions"),
  taste: msg("Evolving taste"),
  playbook: msg("Playbook & skills"),
  journal: msg({ context: "an assistant's dated notes" })`Journal`,
};

export const ASSISTANT_BRAIN_FILE_DESCRIPTIONS: Record<AssistantBrainFileKey, BrainLabel> = {
  role: msg("The goal, where the assistant looks for ideas, and what it may do without asking."),
  taste: msg("What good work looks like now, with outdated rules marked as superseded."),
  playbook: msg("Steps that worked, learned from corrections and finished work."),
  journal: msg("Short dated notes on what the assistant did, learned, and suggested."),
};

export const ASSISTANT_ROLE_SUMMARIES: Record<AssistantCoverRole, BrainLabel> = {
  "Chief of Staff": msg(
    "Runs the logistics: keeps work moving across apps and assistants, and brings you only the decisions that need you.",
  ),
  Engineer: msg("Builds and maintains the software, from a clear problem to a verified change."),
  Product: msg("Decides what is worth building next, and why, from what users need."),
  Social: msg("Grows the audience with posts worth stopping for, in the account's own voice."),
  Editor: msg("Turns raw material into a finished cut that holds attention to the end."),
  Research: msg("Finds what is true and what it means for the goal, with sources."),
  Analyst: msg("Turns numbers into a clear answer about what changed, why, and what to do."),
  "VC Scout": msg("Spots promising companies early and makes the case for or against each one."),
  General: msg("Moves your goal forward, whatever the next step turns out to be."),
};

export const ASSISTANT_HEARTBEAT_LABELS: Record<AssistantHeartbeatPreset, BrainLabel> = {
  off: msg({ context: "the assistant does not wake up on its own" })`Off`,
  "30m": msg("Every 30 min"),
  "45m": msg("Every 45 min"),
  "60m": msg("Every hour"),
  "2h": msg("Every 2 hours"),
  daily: msg("Daily at 9:00 AM"),
};

/** The assistant's heartbeat, a running one first when it somehow has several. */
export function findAssistantHeartbeatTask(
  tasks: ReadonlyArray<ScheduledTask>,
  threadId: ThreadId,
): ScheduledTask | null {
  const heartbeats = tasks.filter((task) => isAssistantHeartbeatTask(task, threadId));
  return heartbeats.find((task) => task.enabled) ?? heartbeats[0] ?? null;
}

/**
 * The save that starts, changes or stops an assistant's heartbeat. An existing one keeps the title
 * and prompt the user may have edited. A null `schedule` keeps the stored one, or for a new
 * heartbeat uses the role's own pace.
 */
export function buildAssistantHeartbeatUpsertInput(input: {
  readonly task: ScheduledTask | null | undefined;
  readonly thread: {
    readonly id: ThreadId;
    readonly projectId: ProjectId;
    readonly title: string;
    readonly modelSelection: ModelSelection;
    readonly runtimeMode: RuntimeMode;
    readonly interactionMode: ProviderInteractionMode;
  };
  readonly role: AssistantCoverRole;
  readonly schedule: AssistantHeartbeatSchedule | null;
  readonly enabled: boolean;
  /** The client that starts a new heartbeat. An existing one keeps its own. */
  readonly creationSource: "web" | "mobile";
}): ScheduledTaskUpsertInput {
  const { task, thread, role, schedule, enabled } = input;
  const shared = {
    enabled,
    projectId: thread.projectId,
    threadId: thread.id,
    threadMode: "continue",
    modelSelection: thread.modelSelection,
    runtimeMode: thread.runtimeMode,
    interactionMode: thread.interactionMode,
  } as const;
  return task
    ? {
        ...shared,
        id: task.id,
        requireExisting: true,
        title: task.title,
        prompt: task.prompt,
        schedule: schedule ?? task.schedule,
        workspaceStrategy: task.workspaceStrategy,
        creationSource: task.creationSource,
      }
    : {
        ...shared,
        commandId: assistantHeartbeatCommandId(thread.id),
        title: assistantHeartbeatTitle(thread.title),
        prompt: buildAssistantHeartbeatPrompt({ name: thread.title, role }),
        schedule: schedule ?? {
          type: "interval",
          everyMs: ASSISTANT_ROLE_PROFILES[role].defaultHeartbeatEveryMs,
        },
        sendMode: "queue",
        workspaceStrategy: { type: "root" },
        creationSource: input.creationSource,
      };
}
