import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as SchemaTransformation from "effect/SchemaTransformation";

import { TrimmedNonEmptyString } from "./baseSchemas.ts";

export const ASSISTANT_COVER_TITLE_MAX_LENGTH = 32;

export const AssistantCoverGear = Schema.Literals([
  "plain",
  "scout",
  "readers",
  "studio",
  "shades",
]);
export type AssistantCoverGear = typeof AssistantCoverGear.Type;

export const AssistantCoverBackground = Schema.Literals([
  "cobalt",
  "lime",
  "vermilion",
  "blossom",
  "butter",
  "lavender",
  "slate",
  "spruce",
  "plum",
  "clay",
  "umber",
  "marine",
]);
export type AssistantCoverBackground = typeof AssistantCoverBackground.Type;

export const AssistantCoverStyle = Schema.Literals(["poster", "repeat", "heavy"]);
export type AssistantCoverStyle = typeof AssistantCoverStyle.Type;

/** An assistant's portrait: Skip, what he wears, and the poster behind him. */
export const AssistantCover = Schema.Struct({
  gear: AssistantCoverGear,
  /** Whether Skip wears the beanie `tone` colors. */
  hat: Schema.Boolean,
  /** Lowercase, so equal colors compare equal. */
  tone: Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/i)).pipe(
    Schema.decode(SchemaTransformation.toLowerCase()),
  ),
  background: AssistantCoverBackground,
  style: AssistantCoverStyle,
  /** Lettering of its own. Absent follows the thread's title. */
  title: Schema.optional(
    TrimmedNonEmptyString.check(Schema.isMaxLength(ASSISTANT_COVER_TITLE_MAX_LENGTH)),
  ),
});
export type AssistantCover = typeof AssistantCover.Type;

/**
 * A cover read back from storage or another build. One this build cannot draw, such as a newer
 * palette, reads as absent instead of failing the whole thread.
 */
export const StoredAssistantCover = Schema.UndefinedOr(AssistantCover).pipe(
  Schema.catchDecoding(() => Effect.succeedSome(undefined)),
);
