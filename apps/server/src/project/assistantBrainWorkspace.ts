import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  ASSISTANT_BRAIN_POINTER_FILE,
  parseAssistantRoleFromMarkdown,
  seedAssistantBrainFiles,
} from "@t3tools/shared/assistant-brain";
import { ATOMIC_WRITE_TEMP_PREFIX } from "@t3tools/shared/atomicWrite";
import { resolveAssistantRole } from "@t3tools/shared/assistantCover";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import * as ManagedProjectFolders from "./ManagedProjectFolders.ts";

export class AssistantBrainSeedError extends Schema.TaggedError<AssistantBrainSeedError>()(
  "AssistantBrainSeedError",
  {
    file: Schema.String,
    stage: Schema.Literals(["inspect", "read", "write"]),
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return "Could not set up the assistant's files. Try again.";
  }
}

/** Something that is not a file has the name of a brain file, so a retry cannot help. */
export class AssistantBrainBlockedError extends Schema.TaggedError<AssistantBrainBlockedError>()(
  "AssistantBrainBlockedError",
  { file: Schema.String, entryType: Schema.String },
) {
  override get message(): string {
    return `${this.file} in the assistant's folder is a folder or a link, not a file. Move it away, then try again.`;
  }
}

export interface AssistantBrainInput {
  readonly name: string;
  /** The role picked for it. Without one, an existing ROLE.md says it, and then the name. */
  readonly role?: string | undefined;
  readonly instructions?: string | undefined;
}

export interface AssistantBrainSeedResult {
  readonly created: ReadonlyArray<string>;
  /** Files that were already there and stay as they were. */
  readonly existing: ReadonlyArray<string>;
}

type EntryState = "missing" | "empty" | "present";

const seedFailure = (file: string, stage: AssistantBrainSeedError["stage"]) => (cause: unknown) =>
  new AssistantBrainSeedError({ file, stage, cause });

/** Does not follow a link, so one is never read or written through. */
const inspectEntry = Effect.fn("AssistantBrain.inspectEntry")(function* (
  workspaceRoot: string,
  file: string,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const info = yield* fileSystem.lstat(path.join(workspaceRoot, file)).pipe(
    Effect.catchIf(
      (error) => error.reason._tag === "NotFound",
      () => Effect.succeed(null),
    ),
    Effect.mapError(seedFailure(file, "inspect")),
  );
  if (info === null) return "missing" satisfies EntryState;
  if (info.type !== "File") {
    return yield* new AssistantBrainBlockedError({ file, entryType: info.type });
  }
  return (info.size > 0n ? "present" : "empty") satisfies EntryState;
});

/**
 * Publishes a complete file under its name, or leaves what is there. A hard link of a finished file
 * fails when the name is taken, so neither a crash nor another writer can lose or halve a file.
 */
const publishFile = Effect.fn("AssistantBrain.publishFile")(function* (
  workspaceRoot: string,
  file: string,
  contents: string,
  state: EntryState,
) {
  if (state === "present") return false;
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = path.join(workspaceRoot, file);
  const link = (from: string) =>
    fileSystem.link(from, target).pipe(
      Effect.as(true),
      Effect.catchIf(
        (error) => error.reason._tag === "AlreadyExists",
        () => Effect.succeed(false),
      ),
    );
  const published = yield* Effect.scoped(
    Effect.gen(function* () {
      const tempDirectory = yield* Effect.acquireRelease(
        fileSystem.makeTempDirectory({
          directory: workspaceRoot,
          prefix: ATOMIC_WRITE_TEMP_PREFIX,
        }),
        (directory) =>
          fileSystem.remove(directory, { recursive: true }).pipe(Effect.ignore({ log: true })),
      );
      const finished = path.join(tempDirectory, "contents.tmp");
      yield* Effect.scoped(
        Effect.gen(function* () {
          const handle = yield* fileSystem.open(finished, { flag: "wx" });
          yield* handle.writeAll(new TextEncoder().encode(contents));
          yield* handle.sync;
        }),
      );
      if (state === "empty") {
        // Moved away rather than replaced, since it can have been filled in the meantime.
        const aside = path.join(tempDirectory, "empty.tmp");
        yield* fileSystem.rename(target, aside);
        const moved = yield* fileSystem.lstat(aside);
        if (moved.type !== "File" || moved.size > 0n) {
          yield* moved.type === "File" ? link(aside) : fileSystem.rename(aside, target);
          return false;
        }
      }
      return yield* link(finished);
    }),
  ).pipe(Effect.mapError(seedFailure(file, "write")));
  // The name was taken after all: by another writer's file, or by something that blocks ours.
  if (!published) yield* inspectEntry(workspaceRoot, file);
  return published;
}, Effect.uninterruptible);

/**
 * Writes the files an assistant starts with into its folder, which the caller has checked. A file
 * with text in it is kept, so running this again only adds what is missing.
 */
const seedAssistantBrainWorkspace = Effect.fn("AssistantBrain.seedWorkspace")(function* (
  input: AssistantBrainInput & { readonly workspaceRoot: string },
) {
  const { workspaceRoot, name, instructions } = input;
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const now = yield* DateTime.withCurrentZoneLocal(DateTime.nowInCurrentZone);
  const roleState = yield* inspectEntry(workspaceRoot, "ROLE.md");
  const writtenRole =
    input.role === undefined && roleState === "present"
      ? parseAssistantRoleFromMarkdown(
          yield* fileSystem
            .readFileString(path.join(workspaceRoot, "ROLE.md"))
            .pipe(Effect.mapError(seedFailure("ROLE.md", "read"))),
        )
      : null;
  const { [ASSISTANT_BRAIN_POINTER_FILE]: pointer, ...brain } = seedAssistantBrainFiles({
    name,
    role: resolveAssistantRole(input.role ?? writtenRole ?? undefined, name),
    instructions,
    today: DateTime.formatIsoDate(now),
  });
  // The pointers go first: clients offer this again while a brain file is missing, not a pointer.
  const files = Object.entries({
    [ASSISTANT_BRAIN_POINTER_FILE]: pointer,
    // Claude Code loads CLAUDE.md, not AGENTS.md.
    "CLAUDE.md": `@${ASSISTANT_BRAIN_POINTER_FILE}\n`,
    ...brain,
  });
  // Every name is checked before the first write, so a blocked one leaves nothing half done.
  const states = yield* Effect.forEach(files, ([file]) => inspectEntry(workspaceRoot, file));
  const created: string[] = [];
  const existing: string[] = [];
  for (const [index, [file, contents]] of files.entries()) {
    const isNew = yield* publishFile(workspaceRoot, file, contents, states[index]!);
    (isNew ? created : existing).push(file);
  }
  return { created, existing } satisfies AssistantBrainSeedResult;
});

/** `seedAssistantBrainWorkspace` for the folder that belongs to this assistant alone. */
export const seedAssistantBrain = Effect.fn("AssistantBrain.seed")(function* (
  input: AssistantBrainInput & { readonly threadId: ThreadId },
) {
  const { threadId, ...brain } = input;
  const folders = yield* ManagedProjectFolders.ManagedProjectFolders;
  const workspaceRoot = yield* folders.assistantFolder(threadId);
  return yield* seedAssistantBrainWorkspace({ ...brain, workspaceRoot });
});
