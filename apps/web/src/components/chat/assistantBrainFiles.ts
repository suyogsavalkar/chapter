import {
  type AssistantBrainFileName,
  seedAssistantBrainFiles,
} from "@t3tools/client-runtime/assistant-brain";
import { assistantCoverRole } from "@t3tools/client-runtime/assistant-cover";
import type { AtomCommandResult } from "@t3tools/client-runtime/state/runtime";
import type { ProjectReadFileResult } from "@t3tools/contracts/project";
import { ASSISTANT_BRAIN_POINTER_FILE } from "@t3tools/shared/assistant-brain";

export type AssistantBrainWorkspaceFile =
  | AssistantBrainFileName
  | typeof ASSISTANT_BRAIN_POINTER_FILE
  | "CLAUDE.md";

/**
 * Creates the brain files a folder lacks. The server has no write that only creates, so each file
 * is read right before its write, and anything but a clear "missing" leaves it alone. Stops at the
 * first failure, which it returns; running it again picks up from there.
 */
export async function createMissingAssistantBrainFiles<R, W>(input: {
  readonly name: string;
  readonly read: (
    file: AssistantBrainWorkspaceFile,
  ) => Promise<AtomCommandResult<Pick<ProjectReadFileResult, "exists">, R>>;
  readonly write: (
    file: AssistantBrainWorkspaceFile,
    contents: string,
  ) => Promise<AtomCommandResult<unknown, W>>;
}): Promise<AtomCommandResult<unknown, R | W> | null> {
  const seeds = seedAssistantBrainFiles({
    name: input.name,
    role: assistantCoverRole(input.name),
  });
  const files: ReadonlyArray<readonly [AssistantBrainWorkspaceFile, string]> = [
    ["ROLE.md", seeds["ROLE.md"]],
    ["TASTE.md", seeds["TASTE.md"]],
    ["PLAYBOOK.md", seeds["PLAYBOOK.md"]],
    ["JOURNAL.md", seeds["JOURNAL.md"]],
    [ASSISTANT_BRAIN_POINTER_FILE, seeds[ASSISTANT_BRAIN_POINTER_FILE]],
    // Claude Code loads CLAUDE.md, not AGENTS.md.
    ["CLAUDE.md", `@${ASSISTANT_BRAIN_POINTER_FILE}\n`],
  ];
  for (const [file, contents] of files) {
    const current = await input.read(file);
    if (current._tag === "Failure") return current;
    if (current.value.exists !== false) continue;
    const written = await input.write(file, contents);
    if (written._tag === "Failure") return written;
  }
  return null;
}
