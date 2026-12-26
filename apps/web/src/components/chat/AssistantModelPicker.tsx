import { useAtomValue } from "@effect/atom-react";
import { resolveProvidersForCwd } from "@t3tools/client-runtime/providerSkills";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import { deriveReportedModelSelection } from "@t3tools/client-runtime/state/thread-execution";
import { threadSupportsProviderHandoff } from "@t3tools/client-runtime/state/thread-workflows";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { projectScriptCwd } from "@t3tools/shared/projectScripts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { useNavigate } from "@tanstack/react-router";
import { useMessages } from "gt-react";
import { ChevronDownIcon } from "lucide-react";

import { useComposerDraftModelState } from "../../composerDraftStore";
import { useEnvironmentSettings } from "../../hooks/useSettings";
import { useStableCallback } from "../../hooks/useStableCallback";
import { draftModelSelectionApplies, threadHasStarted } from "../../lib/chatThreadActions";
import { cn } from "../../lib/utils";
import { resolveModelPickerOptions } from "../../modelSelection";
import { useThreadOutline } from "../../state/entities";
import { primaryServerKeybindingsAtom, providersIgnoringCheckedAtAtom } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { deriveLockedProvider } from "../ChatView.logic";
import { SETTINGS_PICKER_TRIGGER_CLASSNAME } from "../settings/settingsLayout";
import {
  ComposerEffortColumn,
  ComposerPickerFooter,
  describeComposerEffort,
  hasEverydayOptions,
  hasSpeedOptions,
} from "./ComposerModelEffort";
import { resolveComposerTraitsInput } from "./composerProviderState";
import { ProviderModelPicker } from "./ProviderModelPicker";
import { useApplyThreadModelPick } from "./useApplyThreadModelPick";
import { useComposerProviderModel } from "./useComposerProviderModel";
import { useProviderModelSelect } from "./useProviderModelSelect";

// A prompt keyword only sets the effort of the message being written, which has no place here.
const NO_PROMPT_CONTROL = { promptUltrathink: "none", onPromptEdit: () => {} } as const;

/** The composer's model and effort picker, for an assistant whose composer leaves it out. */
export function AssistantModelPicker(props: {
  readonly threadRef: ScopedThreadRef;
  readonly thread: EnvironmentThreadShell;
  readonly project: EnvironmentProject | null;
  readonly showCodingTools: boolean;
}) {
  const { threadRef, thread, project, showCodingTools } = props;
  const { environmentId } = threadRef;
  const m = useMessages();
  const navigate = useNavigate();
  const settings = useEnvironmentSettings(environmentId);
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const providers = useAtomValue(providersIgnoringCheckedAtAtom(environmentId));
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const projection = useThreadOutline(threadRef)?.projection ?? null;
  const draftModelState = useComposerDraftModelState(threadRef);

  const workspaceCwd = project
    ? projectScriptCwd({
        project: { cwd: project.workspaceRoot },
        worktreePath: thread.worktreePath,
      })
    : null;
  const providerStatuses = resolveProvidersForCwd(providers, workspaceCwd);
  const threadStarted = threadHasStarted(thread);
  const supportsProviderSwitchingViaHandoff = threadSupportsProviderHandoff(projection);
  const lockedProvider = deriveLockedProvider({
    thread,
    selectedProvider: draftModelSelectionApplies(draftModelState, threadStarted)
      ? draftModelState.activeProvider
      : null,
    threadProvider: thread.modelSelection.instanceId,
    providers: providerStatuses,
  });
  const pickerLockedProvider = supportsProviderSwitchingViaHandoff ? null : lockedProvider;
  const projectModelSelection = resolveProjectSettings(
    settings,
    thread.projectId,
    project ?? undefined,
  ).settings.defaultModelSelection;
  const {
    providerInstanceEntries,
    selectedProviderEntry,
    lockedContinuationGroupKey,
    selectedInstanceId,
    selectedProvider,
    selectedProviderModels,
    composerModelOptions,
    selectedModel,
  } = useComposerProviderModel({
    providerStatuses,
    settings,
    activeProjectId: thread.projectId,
    threadRef,
    threadModelSelection: thread.modelSelection,
    projectModelSelection,
    promptInjectionState: "none",
    threadStarted,
    candidateInstanceIds: [
      thread.modelSelection.instanceId,
      thread.runtime?.providerInstanceId,
      projectModelSelection?.instanceId,
    ],
    lockedProvider: pickerLockedProvider,
    lockedInstanceId: thread.modelSelection.instanceId,
  });
  const { getModelDisabledReason, onProviderModelSelectStable } = useProviderModelSelect({
    composerDraftTarget: threadRef,
    activeThread: thread,
    activeRuntime: thread.runtime,
    settings,
    providerStatuses,
    lockedProvider,
    supportsProviderSwitchingViaHandoff,
    savesToThread: true,
  });
  const applyThreadModelPick = useApplyThreadModelPick();
  const saveOptions = useStableCallback(() => void applyThreadModelPick(threadRef));

  const noProvider = selectedProviderEntry === undefined;
  const { modelOptionsByInstance, pickerModel } = resolveModelPickerOptions({
    settings,
    instanceEntries: providerInstanceEntries,
    selectedInstanceId,
    selectedProvider,
    selectedModel,
  });
  const traits = noProvider
    ? null
    : resolveComposerTraitsInput({
        provider: selectedProvider,
        instanceId: selectedInstanceId,
        threadRef,
        onDraftModelOptionsChange: saveOptions,
        model: selectedModel,
        models: selectedProviderModels,
        modelOptions: composerModelOptions?.[selectedInstanceId],
        reportedModelSelection: projection ? deriveReportedModelSelection(projection) : null,
        ...NO_PROMPT_CONTROL,
      });
  const effort = describeComposerEffort(traits, settings.effortDisplay, "sm", m, showCodingTools);
  const openProviderSetup = (instanceId: ProviderInstanceId) =>
    void navigate({ to: "/settings/providers", search: { environmentId, instanceId } });

  return (
    <div data-assistant-model-picker className="flex min-w-0">
      <ProviderModelPicker
        environmentId={environmentId}
        workspaceCwd={workspaceCwd}
        popupAlign="end"
        disabled={!canOperate || noProvider}
        activeInstanceId={noProvider ? thread.modelSelection.instanceId : selectedInstanceId}
        model={noProvider ? thread.modelSelection.model : pickerModel}
        lockedProvider={pickerLockedProvider}
        lockedContinuationGroupKey={lockedContinuationGroupKey}
        instanceEntries={providerInstanceEntries}
        keybindings={keybindings}
        modelOptionsByInstance={modelOptionsByInstance}
        triggerClassName={cn(
          SETTINGS_PICKER_TRIGGER_CLASSNAME,
          "group/model-trigger h-11 w-full text-left shrink rounded-lg px-3 sm:max-w-none sm:h-11",
        )}
        triggerSuffix={
          <>
            {effort.suffix}
            <ChevronDownIcon aria-hidden="true" data-composer-control-chevron />
          </>
        }
        triggerDetail={effort.detail}
        effortColumn={
          showCodingTools || hasEverydayOptions(traits) ? (
            <ComposerEffortColumn traits={traits} showCodingOptions={showCodingTools} />
          ) : null
        }
        footer={
          showCodingTools && hasSpeedOptions(traits) ? (
            <ComposerPickerFooter traits={traits} />
          ) : null
        }
        getModelDisabledReason={getModelDisabledReason}
        onInstanceModelChange={onProviderModelSelectStable}
        onOpenProviderSetup={openProviderSetup}
      />
    </div>
  );
}
