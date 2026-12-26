import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import type { ExecutionEnvironmentCapabilities } from "@t3tools/contracts/environment";
import { ANTIGRAVITY_DEFAULT_MODEL } from "@t3tools/contracts/model";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import {
  assistantCoverForRole,
  type AssistantCoverRole,
  assistantCoverRole,
} from "@t3tools/shared/assistantCover";

import { canEditAssistantCover } from "../assistantCover.ts";

export const NEW_ASSISTANT_NAME_MAX_LENGTH = 32;
export const NEW_ASSISTANT_INSTRUCTIONS_MAX_LENGTH = 500;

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
}

export const EMPTY_NEW_ASSISTANT_FORM: NewAssistantForm = {
  name: "",
  look: null,
  provider: null,
  model: null,
  instructions: "",
};

export interface NewAssistantModel {
  readonly slug: string;
  readonly name: string;
  /** Who serves it, for a provider that lists one model from several. */
  readonly subProvider?: string | undefined;
  readonly isDefault?: boolean | undefined;
  readonly isUnavailable?: boolean | undefined;
}

/** A provider that can run the assistant, with the models its picker lists. */
export interface NewAssistantProvider {
  readonly instanceId: ProviderInstanceId;
  readonly label: string;
  readonly models: ReadonlyArray<NewAssistantModel>;
}

/** The providers to offer: those with a model to run, without entries that only stand for one. */
export function newAssistantProviders<P extends NewAssistantProvider>(
  providers: ReadonlyArray<P>,
): ReadonlyArray<P> {
  return providers
    .map((provider) => ({
      ...provider,
      models: provider.models.filter(
        (model) => model.isUnavailable !== true && model.slug !== ANTIGRAVITY_DEFAULT_MODEL,
      ),
    }))
    .filter((provider) => provider.models.length > 0);
}

/**
 * What the form's provider and model come to. `defaultSelection` is what a new thread there starts
 * with. It is kept whole, with its options, until the user picks another provider or a model.
 */
export function resolveNewAssistantModel<P extends NewAssistantProvider>(input: {
  readonly form: Pick<NewAssistantForm, "provider" | "model">;
  readonly providers: ReadonlyArray<P>;
  readonly defaultSelection: ModelSelection | null;
}): {
  /** Null when the default runs on a provider that is not offered. */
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
    null;
  const model = picked?.models.find(({ slug }) => slug === form.model) ?? null;
  if (provider === null) {
    return { provider, model, defaultModel: null, selection: defaultSelection };
  }
  const { instanceId, models } = provider;
  if (defaultSelection?.instanceId === instanceId) {
    return {
      provider,
      model,
      defaultModel: models.find(({ slug }) => slug === defaultSelection.model) ?? null,
      selection: model ? { instanceId, model: model.slug } : defaultSelection,
    };
  }
  const defaultModel = models.find(({ isDefault }) => isDefault) ?? models[0] ?? null;
  const used = model ?? defaultModel;
  return {
    provider,
    model,
    defaultModel,
    selection: used && { instanceId, model: used.slug },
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
