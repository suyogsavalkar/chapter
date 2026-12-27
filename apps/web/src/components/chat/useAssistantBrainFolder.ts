import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  executeAtomQuery,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { AuthFilesystemWriteScope, AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT, useMessages } from "gt-react";
import { useState } from "react";

import { appAtomRegistry } from "~/rpc/atomRegistry";
import { useProject, useQuietThreadShell } from "~/state/entities";
import { useFilesystemReadAccess } from "~/state/filesystem";
import { projectEnvironment } from "~/state/projects";
import { useEnvironmentScope } from "~/state/session";
import { useAtomCommand } from "~/state/use-atom-command";

import { stackedThreadToast, toastManager } from "../ui/toast";
import {
  type AssistantBrainWorkspaceFile,
  createMissingAssistantBrainFiles,
} from "./assistantBrainFiles";

export const assistantBrainFileAtom = (
  environmentId: EnvironmentId,
  cwd: string,
  file: AssistantBrainWorkspaceFile,
) =>
  projectEnvironment.readFile({
    environmentId,
    input: { cwd, relativePath: file, allowMissing: true },
  });

/** The folder an assistant works in, where its brain files are, and what this client may do there. */
export function useAssistantBrainFolder(threadRef: ScopedThreadRef) {
  const { environmentId } = threadRef;
  const gt = useGT();
  const m = useMessages();
  const shell = useQuietThreadShell(threadRef);
  const project = useProject(
    shell === null ? null : scopeProjectRef(environmentId, shell.projectId),
  );
  const readAccess = useFilesystemReadAccess(environmentId);
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const canWriteFiles = useEnvironmentScope(environmentId, AuthFilesystemWriteScope);
  const writeFile = useAtomCommand(projectEnvironment.writeFile, { reportFailure: false });
  const [initializing, setInitializing] = useState(false);
  const cwd = shell?.worktreePath ?? project?.workspaceRoot ?? null;
  const name = shell?.title ?? "";
  const canEdit = canOperate && canWriteFiles;

  /** Creates the files that are missing. True once the folder has them all. */
  const initialize = async (): Promise<boolean> => {
    if (initializing || !canEdit || cwd === null) return false;
    setInitializing(true);
    const failure = await createMissingAssistantBrainFiles({
      name,
      read: (file) =>
        executeAtomQuery(appAtomRegistry, assistantBrainFileAtom(environmentId, cwd, file), {
          reportFailure: false,
          refresh: true,
        }),
      write: async (file, contents) => {
        const result = await writeFile({
          environmentId,
          input: { cwd, relativePath: file, contents },
        });
        appAtomRegistry.refresh(assistantBrainFileAtom(environmentId, cwd, file));
        return result;
      },
    });
    setInitializing(false);
    if (failure === null) {
      toastManager.add({ type: "success", title: gt`${{ name }} now has its brain files` });
      return true;
    }
    if (failure._tag === "Failure" && !isAtomCommandInterrupted(failure)) {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not create the brain files`,
          description:
            thrownErrorMessage(squashAtomCommandFailure(failure), m) ?? gt`An error occurred.`,
        }),
      );
    }
    return false;
  };

  return { cwd, canEdit, readAccess, writeFile, initializing, initialize };
}
