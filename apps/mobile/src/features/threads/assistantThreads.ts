import { useAtomValue } from "@effect/atom-react";
import { canUseAssistantBrain } from "@t3tools/client-runtime/assistant-brain";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { listAssistantEnvironments } from "@t3tools/client-runtime/state/assistant-environments";
import {
  type NewAssistantForm,
  newAssistantBrainInput,
  newAssistantCoverInput,
  resolveNewAssistantModel,
} from "@t3tools/client-runtime/state/new-assistant-form";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import * as ThreadUndo from "@t3tools/client-runtime/state/thread-undo";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { type EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { DEFAULT_PROVIDER_INTERACTION_MODE } from "@t3tools/contracts/providerPolicy";
import type { ServerConfig } from "@t3tools/contracts/server";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveNewThreadModelSelection } from "@t3tools/shared/usageLimits";
import * as Atom from "effect/reactivity/Atom";
import * as Haptics from "expo-haptics";
import { getMessages, msg } from "gt-react-native";
import { useMemo } from "react";

import * as Dialog from "../../components/ui/Dialog";
import {
  buildModelOptions,
  newAssistantProviderOptions,
  resolveDefaultableModelSelection,
  resolveNewTaskModelSelection,
  serverConfigForCwd,
} from "../../lib/modelOptions";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { uuidv4 } from "../../lib/uuid";
import { appAtomRegistry } from "../../state/atom-registry";
import { environmentPresentations } from "../../state/presentation";
import { environmentServerConfigsAtom } from "../../state/server";
import {
  readEnvironmentScope,
  useEnvironmentScope,
  useEnvironmentsWithScope,
} from "../../state/session";
import { environmentThreadShells, threadEnvironment } from "../../state/threads";
import {
  getComposerDraftSnapshot,
  setComposerDraftText,
  waitForComposerDraftsLoaded,
} from "../../state/use-composer-drafts";
import { useWorkspaceEnvironments } from "../../state/workspace";
import type { WorkspaceDetail } from "../layout/workspace/workspace-detail-selection";
import { waitForThreadShell } from "./threadForkNavigation";

/** `assistantWorkspaces` is what a server needs to make an assistant without a project. */
type AssistantCapability = "assistantThreads" | "assistantWorkspaces";

export function useCanCreateAssistant(
  environmentId: EnvironmentId | undefined,
  capability: AssistantCapability = "assistantThreads",
) {
  const supported = useAssistantSupport(environmentId, capability);
  const allowed = useEnvironmentScope(environmentId ?? null, AuthOrchestrationOperateScope);
  return supported && allowed;
}

export function useAssistantSupport(
  environmentId: EnvironmentId | undefined,
  capability: AssistantCapability = "assistantThreads",
) {
  return useAtomValue(
    environmentServerConfigsAtom,
    (configs) =>
      environmentId !== undefined &&
      configs.get(environmentId)?.environment.capabilities[capability] === true,
  );
}

/** The connected machines where "New assistant" works without a project, the current one first. */
export function useAssistantEnvironments(onScreen: EnvironmentId | null) {
  const environments = useWorkspaceEnvironments();
  const operable = useEnvironmentsWithScope(environments, AuthOrchestrationOperateScope);
  // Without providers, so a provider status push leaves the screens that list these alone.
  const configs = useAtomValue(environmentPresentations.serverConfigsAtom);
  return useMemo(
    () =>
      listAssistantEnvironments({
        current: onScreen,
        environments,
        canCreate: ({ environmentId, connectionState }) =>
          connectionState === "connected" &&
          operable.has(environmentId) &&
          configs.get(environmentId)?.environment.capabilities.assistantWorkspaces === true,
      }).map(({ environment: { environmentId, environmentLabel }, named }) => ({
        environmentId,
        label: environmentLabel,
        named,
      })),
    [configs, environments, onScreen, operable],
  );
}

export async function setThreadRole(
  thread: EnvironmentThreadShell,
  threadRole: "assistant" | "standard",
): Promise<void> {
  const m = await getMessages();
  const title =
    threadRole === "assistant"
      ? m(msg("Failed to convert to assistant"))
      : m(msg("Failed to convert to regular thread"));
  if (!readEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope)) {
    Dialog.alert(title, m(msg("This connection cannot change threads.")));
    return;
  }
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  const result = await runAtomCommand(
    appAtomRegistry,
    threadEnvironment.updateMetadata,
    { environmentId: thread.environmentId, input: { threadId: thread.id, threadRole } },
    { reportFailure: false },
  );
  if (result._tag === "Failure") {
    if (isAtomCommandInterrupted(result)) return;
    Dialog.alert(
      title,
      errorDisplayMessage(squashAtomCommandFailure(result), m) ?? m(msg("Try again.")),
    );
    return;
  }
  if (threadRole === "assistant") {
    // An Undo offered before the change could snooze the assistant again.
    const key = scopedThreadKey(thread.environmentId, thread.id);
    for (const kind of ["settle", "snooze", "pin"]) ThreadUndo.invalidate(kind, key);
  }
}

/** What the New assistant sheet was opened for. */
export interface NewAssistantRequest {
  readonly environmentId: EnvironmentId;
  /** Fixed for the sheet, so a retry after a lost reply cannot make a second assistant. */
  readonly threadId: ThreadId;
  /** Null gives the assistant a folder of its own. */
  readonly project: EnvironmentProject | null;
  readonly openThread: (detail: WorkspaceDetail) => void;
}

type NewAssistantTarget = Pick<NewAssistantRequest, "environmentId" | "project">;

/** `RootSheets` shows the sheet while this is set. */
export const newAssistantRequestAtom = Atom.make<NewAssistantRequest | null>(null).pipe(
  Atom.keepAlive,
);

/**
 * The model and access a new thread there starts with, before anyone picks others. `modelSelection`
 * is null when no provider can run.
 */
export function readAssistantDefaults(
  { environmentId, project }: NewAssistantTarget,
  environmentConfig = appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId),
) {
  const config = serverConfigForCwd(environmentConfig, project?.workspaceRoot || null);
  const capability: AssistantCapability = project ? "assistantThreads" : "assistantWorkspaces";
  if (config?.environment.capabilities[capability] !== true) return null;
  const projectId = project?.id ?? null;
  const { settings } = resolveProjectSettings(config.settings, projectId, project);
  const projectDefault = resolveDefaultableModelSelection(
    config,
    settings.defaultModelSelection,
    projectId,
  );
  const { selection } = resolveNewThreadModelSelection({
    defaultSelection: resolveNewTaskModelSelection({
      draftSelection: null,
      projectDefaultSelection: projectDefault,
      stickySelection: null,
      modelOptions: buildModelOptions(config, projectDefault, undefined, projectId),
    }),
    fallbackSelection: config.settings.fallbackModelSelection,
    providers: config.providers,
    settings: config.settings,
    projectId,
    now: Date.now(),
  });
  return { modelSelection: selection, runtimeMode: settings.defaultRuntimeMode };
}

/** The providers that can run an assistant there, each with the models its picker lists. */
export function listNewAssistantProviders(
  { project }: NewAssistantTarget,
  config: ServerConfig | null,
) {
  return newAssistantProviderOptions(
    serverConfigForCwd(config, project?.workspaceRoot || null),
    project?.id ?? null,
  );
}

/**
 * Whether the assistant starts with files of its own and a heartbeat. One in a project shares that
 * project's folder, so it gets neither.
 */
export const newAssistantHasBrain = (
  { project }: NewAssistantTarget,
  config: ServerConfig | null | undefined,
): boolean => project === null && canUseAssistantBrain(config?.environment.capabilities);

/** Leaves the instructions unsent in the assistant's composer, unless something is there already. */
async function draftInstructions(threadKey: string, instructions: string): Promise<void> {
  const text = instructions.trim();
  if (text === "") return;
  // Drafts that cannot be read back still take new text.
  await waitForComposerDraftsLoaded().catch(() => undefined);
  if (getComposerDraftSnapshot(threadKey).text === "") setComposerDraftText(threadKey, text);
}

type CreateAssistantResult =
  | {
      readonly kind: "created";
      /** False while the thread has not reached this client, which cannot open it yet. */
      readonly listed: boolean;
      /** Why the heartbeat asked for is not running. The assistant works without it. */
      readonly heartbeatError?: string | undefined;
    }
  /** `problem` is null when nothing went wrong but the request was given up. */
  | { readonly kind: "failed"; readonly problem: string | null };

export async function createAssistant(
  request: NewAssistantRequest,
  form: NewAssistantForm,
): Promise<CreateAssistantResult> {
  const m = await getMessages();
  const { environmentId, threadId, project } = request;
  if (!readEnvironmentScope(environmentId, AuthOrchestrationOperateScope)) {
    return { kind: "failed", problem: m(msg("This connection cannot create threads.")) };
  }
  const threadRef = scopeThreadRef(environmentId, threadId);
  const threadKey = scopedThreadKey(environmentId, threadId);
  const config = appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId);
  const hasBrain = newAssistantHasBrain(request, config);
  // An earlier attempt can have reached the server without its reply reaching this client. Where
  // the server also sets up files and a heartbeat, asking again finishes what that one left out.
  const mayNeedSetup = hasBrain || (project === null && config === undefined);
  if (
    !mayNeedSetup &&
    appAtomRegistry.get(environmentThreadShells.threadShellAtom(threadRef)) !== null
  ) {
    await draftInstructions(threadKey, form.instructions);
    return { kind: "created", listed: true };
  }
  // Read again, since a provider can run out of usage while the sheet is open.
  const defaults = readAssistantDefaults(request, config);
  const { selection } = resolveNewAssistantModel({
    form,
    providers: listNewAssistantProviders(request, config ?? null),
    defaultSelection: defaults?.modelSelection ?? null,
  });
  if (defaults === null || selection === null) {
    return {
      kind: "failed",
      problem: project
        ? m(msg("No model is available for this project. Check its connection and providers."))
        : m(msg("No model is available. Check the connection and providers.")),
    };
  }
  void Haptics.selectionAsync();
  const result = await runAtomCommand(
    appAtomRegistry,
    threadEnvironment.createAssistant,
    {
      environmentId,
      input: {
        threadId,
        ...(project && { projectId: project.id }),
        title: form.name.trim(),
        creationSource: "mobile",
        ...defaults,
        modelSelection: selection,
        interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
        ...newAssistantCoverInput(form, config?.environment.capabilities),
        ...(hasBrain && newAssistantBrainInput(form, config?.environment.capabilities)),
      },
    },
    { reportFailure: false },
  );
  if (result._tag === "Failure") {
    return {
      kind: "failed",
      problem: isAtomCommandInterrupted(result)
        ? null
        : (errorDisplayMessage(squashAtomCommandFailure(result), m) ??
          m(msg("Reconnect and check the thread list before trying again."))),
    };
  }
  // The server wrote them into the assistant's role file, so a draft would say them twice.
  if (!hasBrain) await draftInstructions(threadKey, form.instructions);
  return {
    kind: "created",
    listed: await waitForThreadShell(threadRef),
    heartbeatError: result.value.heartbeatError,
  };
}

/**
 * Starts an assistant without a project on one of `environments`. It stays on that machine, so the
 * user picks when there is a choice.
 */
export async function chooseNewAssistant(
  environments: readonly { readonly environmentId: EnvironmentId; readonly label: string }[],
  openThread: (detail: WorkspaceDetail) => void,
): Promise<void> {
  const [first, ...others] = environments;
  if (first === undefined) return;
  if (others.length === 0) return promptNewAssistant(first, openThread);
  const m = await getMessages();
  void Dialog.choose(
    m(msg("New assistant")),
    environments.map((environment) => ({
      text: m(msg`On ${{ environment: environment.label }}`),
      onPress: () => promptNewAssistant(environment, openThread),
    })),
  );
}

/**
 * Opens the New assistant sheet, which creates the assistant and opens it. It works in the
 * project's root, or in a folder of its own when `target` is only a machine or the shared No
 * project folder.
 */
export function promptNewAssistant(
  target: EnvironmentProject | { readonly environmentId: EnvironmentId },
  openThread: (detail: WorkspaceDetail) => void,
): void {
  appAtomRegistry.set(newAssistantRequestAtom, {
    environmentId: target.environmentId,
    threadId: ThreadId.make(uuidv4()),
    project: "id" in target && !target.isScratch ? target : null,
    openThread,
  });
}
