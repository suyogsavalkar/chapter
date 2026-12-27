import {
  ASSISTANT_BRAIN_FILES,
  type AssistantBrainFileName,
  isDedicatedAssistantProject,
  parseAssistantRoleFromMarkdown,
} from "@t3tools/client-runtime/assistant-brain";
import { assistantCoverRole } from "@t3tools/client-runtime/assistant-cover";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { AuthFilesystemWriteScope, AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ProjectReadFileResult } from "@t3tools/contracts/project";
import { ASSISTANT_BRAIN_POINTER_FILE } from "@t3tools/shared/assistant-brain";
import type { AssistantCoverRole } from "@t3tools/shared/assistantCover";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useGT, useMessages } from "gt-react";
import { useState } from "react";

import { appAtomRegistry } from "~/rpc/atomRegistry";
import { useProject, useQuietThreadShell } from "~/state/entities";
import { useFilesystemReadAccess } from "~/state/filesystem";
import { projectEnvironment } from "~/state/projects";
import { useEnvironmentQuerySelector } from "~/state/query";
import { useEnvironmentScope } from "~/state/session";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";

import { stackedThreadToast, toastManager } from "../ui/toast";

type AssistantBrainWorkspaceFile =
  | AssistantBrainFileName
  | typeof ASSISTANT_BRAIN_POINTER_FILE
  | "CLAUDE.md";

/** The files the user sees, then the ones that make a provider load them. */
export const ASSISTANT_BRAIN_WORKSPACE_FILES: ReadonlyArray<AssistantBrainWorkspaceFile> = [
  ...ASSISTANT_BRAIN_FILES.map(({ name }) => name),
  ASSISTANT_BRAIN_POINTER_FILE,
  "CLAUDE.md",
];

export const assistantBrainFileAtom = (
  environmentId: EnvironmentId,
  cwd: string,
  file: AssistantBrainWorkspaceFile,
) =>
  projectEnvironment.readFile({
    environmentId,
    input: { cwd, relativePath: file, allowMissing: true },
  });

/** Whether the assistant works in the folder made for it. A folder it shares gets no brain files. */
export const hasAssistantBrainFolder = (
  shell: Pick<EnvironmentThreadShell, "id" | "projectId" | "worktreePath">,
): boolean => isDedicatedAssistantProject(shell.projectId, shell.id) && shell.worktreePath === null;

function useBrainWorkspace(threadRef: ScopedThreadRef) {
  const { environmentId } = threadRef;
  const shell = useQuietThreadShell(threadRef);
  const project = useProject(
    shell !== null && hasAssistantBrainFolder(shell)
      ? scopeProjectRef(environmentId, shell.projectId)
      : null,
  );
  const readAccess = useFilesystemReadAccess(environmentId);
  return { name: shell?.title ?? "", project, cwd: project?.workspaceRoot ?? null, readAccess };
}

/** The folder an assistant's brain files are in, and what this client may do there. */
export function useAssistantBrainFolder(threadRef: ScopedThreadRef) {
  const { environmentId, threadId } = threadRef;
  const gt = useGT();
  const m = useMessages();
  const { name, project, cwd, readAccess } = useBrainWorkspace(threadRef);
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const canWriteFiles = useEnvironmentScope(environmentId, AuthFilesystemWriteScope);
  const writeFile = useAtomCommand(projectEnvironment.writeFile, { reportFailure: false });
  const initializeBrain = useOrchestrationCommand(threadEnvironment.initializeAssistantBrain, {
    reportFailure: false,
  });
  const [initializing, setInitializing] = useState(false);

  /** Creates the files that are missing. True once the folder has them all. */
  const initialize = async (): Promise<boolean> => {
    if (initializing || !canOperate || cwd === null) return false;
    setInitializing(true);
    // Without a role, the server keeps the one an existing ROLE.md names.
    const result = await initializeBrain({ environmentId, input: { threadId } });
    setInitializing(false);
    // Also after a failure, which can come after some of the files were created.
    for (const file of ASSISTANT_BRAIN_WORKSPACE_FILES) {
      appAtomRegistry.refresh(assistantBrainFileAtom(environmentId, cwd, file));
    }
    if (result._tag === "Success") {
      toastManager.add({ type: "success", title: gt`${{ name }} now has its brain files` });
      return true;
    }
    if (!isAtomCommandInterrupted(result)) {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not create the brain files`,
          description:
            thrownErrorMessage(squashAtomCommandFailure(result), m) ?? gt`An error occurred.`,
        }),
      );
    }
    return false;
  };

  return {
    cwd,
    projectId: project?.id ?? null,
    readAccess,
    canInitialize: canOperate,
    canEdit: canOperate && canWriteFiles,
    writeFile,
    initializing,
    initialize,
  };
}

/** Undefined until the file is read. Null when it names no role. */
const selectWrittenRole = (result: AsyncResult.AsyncResult<ProjectReadFileResult, unknown>) =>
  AsyncResult.isInitial(result)
    ? undefined
    : parseAssistantRoleFromMarkdown(AsyncResult.getOrElse(result, () => null)?.contents ?? "");

/** The role ROLE.md names, or else the one the assistant's name suggests. */
export function useAssistantBrainRole(threadRef: ScopedThreadRef): {
  readonly role: AssistantCoverRole;
  /** While its role file is still being read, `role` is a guess. */
  readonly isPending: boolean;
} {
  const { name, cwd, readAccess } = useBrainWorkspace(threadRef);
  const canRead = cwd !== null && readAccess.canReadFiles;
  const written = useEnvironmentQuerySelector(
    canRead ? assistantBrainFileAtom(threadRef.environmentId, cwd, "ROLE.md") : null,
    selectWrittenRole,
  );
  return {
    role: written ?? assistantCoverRole(name),
    isPending: cwd !== null && (canRead ? written === undefined : readAccess.isPending),
  };
}
