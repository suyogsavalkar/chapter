import { type EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import * as Schema from "effect/Schema";
import { msg } from "gt-i18n";

import type { Marked } from "./errors/translatable.ts";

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
  /** The computer has nowhere for an assistant to work yet. */
  "noProject" | "noSubscription" | "notAllowed" | "unsupported" | "disconnected" | "failed";

export type CreateFirstAssistantResult =
  | { readonly kind: "created"; readonly threadRef: ScopedThreadRef }
  | {
      readonly kind: "failed";
      readonly reason: FirstAssistantFailure;
      /** The server's own explanation, already in the user's language. */
      readonly detail: string | null;
    };

const FAILURE_COPY: Record<FirstAssistantFailure, Marked> = {
  noProject: msg(
    "Chapter can't create an assistant on this computer yet. Nothing was created, and the name is saved here. You can skip this for now and start chatting without one.",
  ),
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
