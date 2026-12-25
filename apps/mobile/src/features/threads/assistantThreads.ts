import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { listAssistantEnvironments } from "@t3tools/client-runtime/state/assistant-environments";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import * as ThreadUndo from "@t3tools/client-runtime/state/thread-undo";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { type EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { DEFAULT_PROVIDER_INTERACTION_MODE } from "@t3tools/contracts/providerPolicy";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveNewThreadModelSelection } from "@t3tools/shared/usageLimits";
import * as Haptics from "expo-haptics";
import { getMessages, msg } from "gt-react-native";
import { useMemo } from "react";

import * as Dialog from "../../components/ui/Dialog";
import {
  buildModelOptions,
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
import { useWorkspaceEnvironments } from "../../state/workspace";
import type { WorkspaceDetail } from "../layout/workspace/workspace-detail-selection";
import { waitForThreadShell, watchShownPage } from "./threadForkNavigation";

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

/** Fixed when the name is asked for, so a retry after a lost reply cannot make a second one. */
interface NewAssistant {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  /** Null gives the assistant a folder of its own. */
  readonly project: EnvironmentProject | null;
}

/** The model and access a new thread there starts with, before anyone picks others. */
export function readAssistantDefaults({
  environmentId,
  project,
}: Pick<NewAssistant, "environmentId" | "project">) {
  const config = serverConfigForCwd(
    appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId),
    project?.workspaceRoot || null,
  );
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
  return selection && { modelSelection: selection, runtimeMode: settings.defaultRuntimeMode };
}

async function createAssistant(
  assistant: NewAssistant,
  name: string,
  openThread: (detail: WorkspaceDetail) => void,
): Promise<void> {
  const m = await getMessages();
  const failureTitle = m(msg("Could not create assistant"));
  const title = name.trim();
  if (title === "") {
    Dialog.alert(failureTitle, m(msg("Enter a name for the assistant.")));
    return;
  }
  const { environmentId, threadId, project } = assistant;
  if (!readEnvironmentScope(environmentId, AuthOrchestrationOperateScope)) {
    Dialog.alert(failureTitle, m(msg("This connection cannot create threads.")));
    return;
  }
  const threadRef = scopeThreadRef(environmentId, threadId);
  // An earlier attempt can have reached the server without its reply reaching this client.
  if (appAtomRegistry.get(environmentThreadShells.threadShellAtom(threadRef)) !== null) {
    openThread({ name: "Thread", params: { environmentId, threadId } });
    return;
  }
  const defaults = readAssistantDefaults(assistant);
  if (!defaults) {
    Dialog.alert(
      failureTitle,
      project
        ? m(msg("No model is available for this project. Check its connection and providers."))
        : m(msg("No model is available. Check the connection and providers.")),
    );
    return;
  }
  const stillOnSourcePage = watchShownPage();
  void Haptics.selectionAsync();
  const result = await runAtomCommand(
    appAtomRegistry,
    threadEnvironment.createAssistant,
    {
      environmentId,
      input: {
        threadId,
        ...(project && { projectId: project.id }),
        title,
        creationSource: "mobile",
        ...defaults,
        interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
      },
    },
    { reportFailure: false },
  );
  if (result._tag === "Failure") {
    if (isAtomCommandInterrupted(result)) return;
    Dialog.alert(
      failureTitle,
      errorDisplayMessage(squashAtomCommandFailure(result), m) ??
        m(msg("Reconnect and check the thread list before trying again.")),
      [
        { text: m(msg("Cancel")), style: "cancel" },
        {
          text: m(msg("Try again")),
          onPress: () => void createAssistant(assistant, title, openThread),
        },
      ],
    );
    return;
  }
  if (!(await waitForThreadShell(threadRef))) {
    Dialog.alert(
      m(msg("Assistant created")),
      m(
        msg(
          "Its thread data did not reach this client. Reconnect and try opening it from the thread list.",
        ),
      ),
    );
    return;
  }
  if (stillOnSourcePage()) openThread({ name: "Thread", params: { environmentId, threadId } });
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
      onPress: () => void promptNewAssistant(environment, openThread),
    })),
  );
}

/**
 * Asks for a name, then creates the assistant and opens it. It works in the project's root, or in
 * a folder of its own when `target` is only a machine or the shared No project folder.
 */
export async function promptNewAssistant(
  target: EnvironmentProject | { readonly environmentId: EnvironmentId },
  openThread: (detail: WorkspaceDetail) => void,
): Promise<void> {
  const m = await getMessages();
  const assistant: NewAssistant = {
    environmentId: target.environmentId,
    threadId: ThreadId.make(uuidv4()),
    project: "id" in target && !target.isScratch ? target : null,
  };
  void Dialog.prompt({
    title: m(msg("New assistant")),
    message: m(msg("An assistant keeps its name and stays in your list until you archive it.")),
    placeholder: m(msg("Assistant name")),
    initialValue: "",
    confirmText: m(msg({ context: "verb, creates an assistant" })`Create`),
    onConfirm: (name) => void createAssistant(assistant, name, openThread),
  });
}
