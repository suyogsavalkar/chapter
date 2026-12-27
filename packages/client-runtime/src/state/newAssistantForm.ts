import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import type { ExecutionEnvironmentCapabilities } from "@t3tools/contracts/environment";
import { ANTIGRAVITY_DEFAULT_MODEL } from "@t3tools/contracts/model";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { isProviderAvailable, type ServerProvider } from "@t3tools/contracts/server";
import {
  assistantCoverForRole,
  type AssistantCoverRole,
  assistantCoverRole,
} from "@t3tools/shared/assistantCover";
import {
  ASSISTANT_HEARTBEAT_OPTIONS,
  type AssistantHeartbeatPreset,
} from "@t3tools/shared/assistant-brain";
import { isRuntimeModelDefaultAlias, resolveSelectableModel } from "@t3tools/shared/model";

import { canUseAssistantBrain } from "../assistantBrain.ts";
import { canEditAssistantCover } from "../assistantCover.ts";
import { isProviderSnapshotPickerReady } from "./providerInstanceDisplay.ts";

export const NEW_ASSISTANT_NAME_MAX_LENGTH = 32;

/** What the user has entered for a new assistant. */
export interface NewAssistantForm {
  readonly name: string;
  /** Null follows the name. */
  readonly look: AssistantCoverRole | null;
  /** Null follows the default for new threads. */
  readonly provider: ProviderInstanceId | null;
  /** A model of `provider`. Null leaves the model to Chapter. */
  readonly model: string | null;
  readonly instructions: string;
  /** How often the assistant wakes up to work on its own. Null is off. */
  readonly heartbeatEveryMs: number | null;
}

export const EMPTY_NEW_ASSISTANT_FORM: NewAssistantForm = {
  name: "",
  look: null,
  provider: null,
  model: null,
  instructions: "",
  heartbeatEveryMs: 45 * 60_000,
};

interface NewAssistantHeartbeatOption {
  readonly preset: AssistantHeartbeatPreset;
  readonly heartbeatEveryMs: number | null;
}

/** The heartbeats to offer for a new assistant. A daily one can be picked once it exists. */
export const NEW_ASSISTANT_HEARTBEAT_OPTIONS =
  ASSISTANT_HEARTBEAT_OPTIONS.flatMap<NewAssistantHeartbeatOption>(({ preset, schedule }) => {
    if (schedule === null) return [{ preset, heartbeatEveryMs: null }];
    return schedule.type === "interval" ? [{ preset, heartbeatEveryMs: schedule.everyMs }] : [];
  });

export interface NewAssistantModel {
  readonly slug: string;
  readonly name: string;
  /** Who serves it, for a provider that lists one model from several. */
  readonly subProvider?: string | undefined;
  readonly aliases?: ReadonlyArray<string> | undefined;
  readonly isDefault?: boolean | undefined;
  readonly isUnavailable?: boolean | undefined;
}

/** A provider that can run the assistant, with the models its picker lists. */
export interface NewAssistantProvider {
  readonly instanceId: ProviderInstanceId;
  readonly label: string;
  /** What it last reported, which decides whether it is offered. */
  readonly snapshot: ServerProvider;
  readonly models: ReadonlyArray<NewAssistantModel>;
}

/**
 * The providers to offer: those that are ready, or keep an earlier check's models, and have a model
 * to run. Entries that only stand for a model are left out.
 */
export function newAssistantProviders<P extends NewAssistantProvider>(
  providers: ReadonlyArray<P>,
): ReadonlyArray<P> {
  return providers
    .filter(
      ({ snapshot }) => isProviderAvailable(snapshot) && isProviderSnapshotPickerReady(snapshot),
    )
    .map((provider) => ({
      ...provider,
      models: provider.models.filter(
        (model) => model.isUnavailable !== true && model.slug !== ANTIGRAVITY_DEFAULT_MODEL,
      ),
    }))
    .filter((provider) => provider.models.length > 0);
}

/** `selection` as `provider` can run it, or null when its model is not offered anymore. */
function resolveOfferedSelection(
  { snapshot, models }: NewAssistantProvider,
  selection: ModelSelection,
): { readonly model: NewAssistantModel | null; readonly selection: ModelSelection } | null {
  if (isRuntimeModelDefaultAlias(snapshot.driver, selection.model)) {
    const model =
      models.find(({ aliases }) => aliases?.includes(selection.model)) ??
      models.find(({ isDefault }) => isDefault) ??
      null;
    return { model, selection };
  }
  const slug = resolveSelectableModel(snapshot.driver, selection.model, models);
  const model = models.find((candidate) => candidate.slug === slug);
  if (model === undefined) return null;
  return {
    model,
    selection: model.slug === selection.model ? selection : { ...selection, model: model.slug },
  };
}

/**
 * What the form's provider and model come to. `defaultSelection` is what a new thread there starts
 * with. While its model is offered it keeps its options, until the user picks another provider or a
 * model. Otherwise the default of its provider, or of the first one offered, takes its place.
 */
export function resolveNewAssistantModel<P extends NewAssistantProvider>(input: {
  readonly form: Pick<NewAssistantForm, "provider" | "model">;
  readonly providers: ReadonlyArray<P>;
  readonly defaultSelection: ModelSelection | null;
}): {
  /** Null when no provider is offered. */
  readonly provider: P | null;
  /** The picked model. Null while the model is left to Chapter. */
  readonly model: NewAssistantModel | null;
  /** The model Chapter uses when none is picked. */
  readonly defaultModel: NewAssistantModel | null;
  readonly selection: ModelSelection | null;
} {
  const { form, providers, defaultSelection } = input;
  // A provider can sign out or go away while the form is open. Its model then goes with it.
  const picked = providers.find(({ instanceId }) => instanceId === form.provider);
  const provider =
    picked ??
    providers.find(({ instanceId }) => instanceId === defaultSelection?.instanceId) ??
    providers[0] ??
    null;
  if (provider === null) return { provider, model: null, defaultModel: null, selection: null };
  const { instanceId, models } = provider;
  const model = picked?.models.find(({ slug }) => slug === form.model) ?? null;
  const offered =
    defaultSelection?.instanceId === instanceId
      ? resolveOfferedSelection(provider, defaultSelection)
      : null;
  const defaultModel = offered
    ? offered.model
    : (models.find(({ isDefault }) => isDefault) ?? models[0] ?? null);
  const used = model ?? defaultModel;
  return {
    provider,
    model,
    defaultModel,
    selection:
      model === null && offered ? offered.selection : used && { instanceId, model: used.slug },
  };
}

/** The picked look, or the one the name suggests until the user picks. */
export const newAssistantLook = (
  form: Pick<NewAssistantForm, "look" | "name">,
): AssistantCoverRole => form.look ?? assistantCoverRole(form.name);

/** The cover the form shows. Its lettering follows the name, so it has no title of its own. */
export const newAssistantCover = (form: Pick<NewAssistantForm, "look" | "name">): AssistantCover =>
  assistantCoverForRole(newAssistantLook(form));

/** The cover to create the assistant with, left out for a server that does not store covers. */
export const newAssistantCoverInput = (
  form: Pick<NewAssistantForm, "look" | "name">,
  capabilities: Pick<ExecutionEnvironmentCapabilities, "assistantCovers"> | null | undefined,
): { readonly assistantCover?: AssistantCover } =>
  canEditAssistantCover(capabilities) ? { assistantCover: newAssistantCover(form) } : {};

/**
 * The role, goal and heartbeat to create the assistant with, left out for a server that would drop
 * them. They reach only an assistant with a folder of its own, not one started in a project.
 */
export const newAssistantBrainInput = (
  form: Pick<NewAssistantForm, "look" | "name" | "instructions" | "heartbeatEveryMs">,
  capabilities: Pick<ExecutionEnvironmentCapabilities, "assistantBrain"> | null | undefined,
): {
  readonly role?: AssistantCoverRole;
  readonly instructions?: string;
  readonly heartbeatEveryMs?: number | null;
} =>
  canUseAssistantBrain(capabilities)
    ? {
        role: newAssistantLook(form),
        instructions: form.instructions.trim(),
        heartbeatEveryMs: form.heartbeatEveryMs,
      }
    : {};
