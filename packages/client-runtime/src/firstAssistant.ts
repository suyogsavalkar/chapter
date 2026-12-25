import { type EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { DEFAULT_PROVIDER_INTERACTION_MODE } from "@t3tools/contracts/providerPolicy";
import type { ServerConfig } from "@t3tools/contracts/server";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import {
  resolveAutomaticModelSelection,
  resolveNewThreadModelSelection,
} from "@t3tools/shared/usageLimits";
import * as Schema from "effect/Schema";
import { msg } from "gt-i18n";

import { scopeThreadRef } from "./environment/scoped.ts";
import type { Marked } from "./errors/translatable.ts";
import type { CreateAssistantInput } from "./operations/commands.ts";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "./state/runtime.ts";
import { readySubscriptions } from "./state/subscriptionReadiness.ts";

/**
 * The assistant a new user is naming, stored on the device until it exists. The thread id is
 * chosen before the first attempt and kept: the server refuses a second thread with the same id,
 * so neither a retry nor a reload can create the assistant twice.
 */
export const FirstAssistantDraft = Schema.Struct({
  threadId: ThreadId,
  name: Schema.String,
  openStep: Schema.Literals(["connect", "name"]),
});
export type FirstAssistantDraft = typeof FirstAssistantDraft.Type;

export interface CreateFirstAssistantInput {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly name: string;
}

export type FirstAssistantFailure =
  | "noSubscription"
  | "notAllowed"
  | "unsupported"
  | "disconnected"
  | "failed";

export type CreateFirstAssistantResult =
  | { readonly kind: "created"; readonly threadRef: ScopedThreadRef }
  | {
      readonly kind: "failed";
      readonly reason: FirstAssistantFailure;
      /** The server's own explanation, already in the user's language. */
      readonly detail: string | null;
    };

const FAILURE_COPY: Record<FirstAssistantFailure, Marked> = {
  noSubscription: msg(
    "No AI subscription is ready on this computer. Connect one first, then try again. The name is saved here.",
  ),
  notAllowed: msg(
    "You don't have permission to create an assistant on this computer. Ask its owner for access.",
  ),
  unsupported: msg(
    "This computer runs an older version of Chapter that can't create assistants. Update Chapter there, then try again.",
  ),
  disconnected: msg(
    "Chapter can't reach this computer right now. Check that it's on and connected, then try again. The name is saved here.",
  ),
  failed: msg("Your assistant couldn't be created. The name is saved here, so you can try again."),
};

export const firstAssistantFailureCopy = (reason: FirstAssistantFailure): Marked =>
  FAILURE_COPY[reason];

/** The saved default model when its provider is ready, or the first ready one's. Null without any. */
function firstAssistantDefaults(config: ServerConfig, now: number) {
  const providers = readySubscriptions(config);
  const { settings } = resolveProjectSettings(config.settings, null, null);
  const saved = settings.defaultModelSelection;
  const { selection } = resolveNewThreadModelSelection({
    defaultSelection:
      saved !== null && providers.some(({ instanceId }) => instanceId === saved.instanceId)
        ? saved
        : resolveAutomaticModelSelection({ providers, settings: config.settings, projectId: null }),
    fallbackSelection: config.settings.fallbackModelSelection ?? null,
    providers,
    settings: config.settings,
    now,
  });
  return (
    selection && {
      modelSelection: selection,
      runtimeMode: settings.defaultRuntimeMode,
      interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
    }
  );
}

export interface FirstAssistantPlatform {
  readonly creationSource: CreateAssistantInput["creationSource"];
  readonly now: () => number;
  readonly threadExists: (threadRef: ScopedThreadRef) => boolean;
  readonly isConnected: (environmentId: EnvironmentId) => boolean;
  readonly canOperate: (environmentId: EnvironmentId) => boolean;
  readonly readConfig: (environmentId: EnvironmentId) => ServerConfig | null | undefined;
  readonly submit: (request: {
    readonly environmentId: EnvironmentId;
    readonly input: Omit<CreateAssistantInput, "projectId">;
  }) => Promise<AtomCommandResult<unknown, unknown>>;
  readonly errorText: (error: unknown) => string | null | Promise<string | null>;
}

/**
 * Creates the assistant without a project, so the server gives it a folder of its own. Passing the
 * same `threadId` again never creates a second one.
 */
export async function createFirstAssistant(
  { environmentId, threadId, name }: CreateFirstAssistantInput,
  platform: FirstAssistantPlatform,
): Promise<CreateFirstAssistantResult> {
  const failed = (
    reason: FirstAssistantFailure,
    detail: string | null = null,
  ): CreateFirstAssistantResult => ({ kind: "failed", reason, detail });
  const threadRef = scopeThreadRef(environmentId, threadId);
  // An earlier attempt can have reached the server without its reply reaching this client.
  if (platform.threadExists(threadRef)) return { kind: "created", threadRef };
  if (!platform.isConnected(environmentId)) return failed("disconnected");
  if (!platform.canOperate(environmentId)) return failed("notAllowed");
  const config = platform.readConfig(environmentId);
  if (config?.environment.capabilities.assistantWorkspaces !== true) return failed("unsupported");
  const defaults = firstAssistantDefaults(config, platform.now());
  if (defaults === null) return failed("noSubscription");

  const result = await platform.submit({
    environmentId,
    input: { threadId, title: name.trim(), creationSource: platform.creationSource, ...defaults },
  });
  if (result._tag === "Success" || platform.threadExists(threadRef)) {
    return { kind: "created", threadRef };
  }
  return failed(
    "failed",
    isAtomCommandInterrupted(result)
      ? null
      : await platform.errorText(squashAtomCommandFailure(result)),
  );
}
