import type { ServerProvider } from "@t3tools/contracts/server";
import { formatModelSlugName, resolveSelectableModel } from "@t3tools/shared/model";

import { resolveModelShortName } from "./providerClients.ts";
import { resolveProviderInstanceDisplayName } from "./state/providerInstanceDisplay.ts";

/** Who answers in an assistant chat, such as "Codex · GPT-6". The model alone until the provider is known. */
export function assistantModelLabel(
  provider:
    | Pick<ServerProvider, "instanceId" | "driver" | "displayName" | "models">
    | null
    | undefined,
  modelSlug: string,
): string {
  if (!provider) return formatModelSlugName(modelSlug);
  const slug = resolveSelectableModel(provider.driver, modelSlug, provider.models) ?? modelSlug;
  const model = provider.models.find((candidate) => candidate.slug === slug);
  const modelName = model
    ? (resolveModelShortName(model, provider.driver) ?? model.name)
    : formatModelSlugName(modelSlug);
  return `${resolveProviderInstanceDisplayName(provider)} · ${modelName}`;
}

/**
 * The line under an assistant's name on mobile. Its route joins a breadcrumb that starts with the
 * role, or a connection status in its place; only the breadcrumb gives way to the model.
 */
export function assistantHeaderSubtitle(input: {
  readonly subtitle: string;
  readonly roleLabel: string;
  readonly modelLabel: string;
}): string {
  const isBreadcrumb =
    input.subtitle === input.roleLabel || input.subtitle.startsWith(`${input.roleLabel} · `);
  return isBreadcrumb ? input.modelLabel : input.subtitle;
}
