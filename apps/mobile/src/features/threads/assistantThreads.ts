import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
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
import { environmentServerConfigsAtom } from "../../state/server";
import { readEnvironmentScope, useEnvironmentScope } from "../../state/session";
import { threadEnvironment } from "../../state/threads";
import type { WorkspaceDetail } from "../layout/workspace/workspace-detail-selection";
import { waitForThreadShell, watchShownPage } from "./threadForkNavigation";

export function useCanCreateAssistant(environmentId: EnvironmentId | undefined) {
  const supported = useAssistantSupport(environmentId);
  const allowed = useEnvironmentScope(environmentId ?? null, AuthOrchestrationOperateScope);
  return supported && allowed;
}

export function useAssistantSupport(environmentId: EnvironmentId | undefined) {
  return useAtomValue(
    environmentServerConfigsAtom,
    (configs) =>
      environmentId !== undefined &&
      configs.get(environmentId)?.environment.capabilities.assistantThreads === true,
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

/** The model and access a new thread in `project` starts with, before anyone picks others. */
function readAssistantDefaults(project: EnvironmentProject) {
  const config = serverConfigForCwd(
    appAtomRegistry.get(environmentServerConfigsAtom).get(project.environmentId),
    project.workspaceRoot || null,
  );
  if (config?.environment.capabilities.assistantThreads !== true) return null;
  const { settings } = resolveProjectSettings(config.settings, project.id, project);
  const projectDefault = resolveDefaultableModelSelection(
    config,
    settings.defaultModelSelection,
    project.id,
  );
  const { selection } = resolveNewThreadModelSelection({
    defaultSelection: resolveNewTaskModelSelection({
      draftSelection: null,
      projectDefaultSelection: projectDefault,
      stickySelection: null,
      modelOptions: buildModelOptions(config, projectDefault, undefined, project.id),
    }),
    fallbackSelection: config.settings.fallbackModelSelection,
    providers: config.providers,
    settings: config.settings,
    projectId: project.id,
    now: Date.now(),
  });
  return selection && { modelSelection: selection, runtimeMode: settings.defaultRuntimeMode };
}

async function createAssistant(
  project: EnvironmentProject,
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
  const { environmentId } = project;
  if (!readEnvironmentScope(environmentId, AuthOrchestrationOperateScope)) {
    Dialog.alert(failureTitle, m(msg("This connection cannot create threads.")));
    return;
  }
  const defaults = readAssistantDefaults(project);
  if (!defaults) {
    Dialog.alert(
      failureTitle,
      m(msg("No model is available for this project. Check its connection and providers.")),
    );
    return;
  }
  const threadId = ThreadId.make(uuidv4());
  const stillOnSourcePage = watchShownPage();
  void Haptics.selectionAsync();
  const result = await runAtomCommand(
    appAtomRegistry,
    threadEnvironment.createAssistant,
    {
      environmentId,
      input: {
        threadId,
        projectId: project.id,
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
    );
    return;
  }
  if (!(await waitForThreadShell(scopeThreadRef(environmentId, threadId)))) {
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

/** Asks for a name, then creates the assistant in `project` and opens it. */
export async function promptNewAssistant(
  project: EnvironmentProject,
  openThread: (detail: WorkspaceDetail) => void,
): Promise<void> {
  const m = await getMessages();
  void Dialog.prompt({
    title: m(msg("New assistant")),
    message: m(msg("An assistant keeps its name and stays in your list until you archive it.")),
    placeholder: m(msg("Assistant name")),
    initialValue: "",
    confirmText: m(msg({ context: "verb, creates an assistant" })`Create`),
    onConfirm: (name) => void createAssistant(project, name, openThread),
  });
}
