import { ProjectId } from "@t3tools/contracts/baseSchemas";
import {
  ASSISTANT_BRAIN_POINTER_FILE,
  seedAssistantBrainFiles,
} from "@t3tools/shared/assistant-brain";
import { resolveAssistantRole } from "@t3tools/shared/assistantCover";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import * as ProjectService from "./ProjectService.ts";

export class AssistantBrainSeedError extends Schema.TaggedError<AssistantBrainSeedError>()(
  "AssistantBrainSeedError",
  {
    projectId: ProjectId,
    stage: Schema.Literals(["read-project", "write-files"]),
    cause: Schema.optional(Schema.Defect()),
  },
) {
  override get message(): string {
    return "Could not set up the assistant's files. Try again.";
  }
}

interface AssistantBrainInput {
  readonly name: string;
  /** The role picked for it. One Chapter does not know, or none, follows the name. */
  readonly role?: string | undefined;
  readonly instructions?: string | undefined;
}

/**
 * Writes the files a new assistant starts with into its folder. A file that is already there is
 * kept, so a retry never undoes an edit.
 */
export const seedAssistantBrainWorkspace = Effect.fn("AssistantBrain.seedWorkspace")(function* (
  input: AssistantBrainInput & { readonly workspaceRoot: string },
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const now = yield* DateTime.withCurrentZoneLocal(DateTime.nowInCurrentZone);
  const files = {
    ...seedAssistantBrainFiles({
      name: input.name,
      role: resolveAssistantRole(input.role, input.name),
      instructions: input.instructions,
      today: DateTime.formatIsoDate(now),
    }),
    // Claude Code loads CLAUDE.md, not AGENTS.md.
    "CLAUDE.md": `@${ASSISTANT_BRAIN_POINTER_FILE}\n`,
  };
  yield* Effect.forEach(
    Object.entries(files),
    ([name, contents]) =>
      // Exclusive create never replaces a file or writes through a link.
      fileSystem
        .writeFileString(path.join(input.workspaceRoot, name), contents, { flag: "wx" })
        .pipe(
          Effect.catchIf(
            (error) => error.reason._tag === "AlreadyExists",
            () => Effect.void,
          ),
        ),
    { discard: true },
  );
});

/** `seedAssistantBrainWorkspace` for the project that `ensureAssistantProject` returned. */
export const seedAssistantBrain = Effect.fn("AssistantBrain.seed")(function* (
  input: AssistantBrainInput & { readonly projectId: ProjectId },
) {
  const { projectId, ...brain } = input;
  const projects = yield* ProjectService.ProjectService;
  const project = yield* projects
    .getById(projectId)
    .pipe(
      Effect.mapError(
        (cause) => new AssistantBrainSeedError({ projectId, stage: "read-project", cause }),
      ),
    );
  if (Option.isNone(project)) {
    return yield* new AssistantBrainSeedError({ projectId, stage: "read-project" });
  }
  yield* seedAssistantBrainWorkspace({
    ...brain,
    workspaceRoot: project.value.workspaceRoot,
  }).pipe(
    Effect.mapError(
      (cause) => new AssistantBrainSeedError({ projectId, stage: "write-files", cause }),
    ),
  );
});
