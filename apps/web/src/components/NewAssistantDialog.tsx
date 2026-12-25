import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import { useState } from "react";
import { create } from "zustand";

import { type NewAssistantTarget, readNewAssistantDefaults } from "../lib/newAssistant";
import { newThreadId } from "../lib/utils";
import { readThreadShell, waitForThreadShell } from "../state/entities";
import { threadEnvironment } from "../state/threads";
import { useOrchestrationCommand } from "../state/use-orchestration-command";
import { buildThreadRouteParams } from "../threadRoutes";
import { DialogWindow } from "./DialogWindow";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";

interface Request {
  readonly target: NewAssistantTarget;
  /** Fixed for the dialog, so a retry after a lost reply cannot create a second assistant. */
  readonly threadId: ThreadId;
}

const useRequest = create<{ request: Request | null }>(() => ({ request: null }));

export function openNewAssistantDialog(target: NewAssistantTarget) {
  useRequest.setState({ request: { target, threadId: newThreadId() } });
}

export function NewAssistantDialogHost() {
  const request = useRequest((state) => state.request);
  if (!request) return null;
  const close = () => {
    if (useRequest.getState().request === request) useRequest.setState({ request: null });
  };
  return (
    <DialogWindow key={request.threadId} onWindowClosed={close}>
      <NewAssistantDialog request={request} close={close} />
    </DialogWindow>
  );
}

function NewAssistantDialog({ request, close }: { request: Request; close: () => void }) {
  const gt = useGT();
  const messages = useMessages();
  const navigate = useNavigate();
  const createAssistant = useOrchestrationCommand(threadEnvironment.createAssistant, {
    reportFailure: false,
  });
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const title = name.trim();

  const submit = async () => {
    if (busy || title.length === 0) return;
    const { target, threadId } = request;
    const threadRef = scopeThreadRef(target.environmentId, threadId);
    // An earlier attempt can have reached the server without its reply reaching this client.
    if (readThreadShell(threadRef) === null) {
      const defaults = readNewAssistantDefaults(target);
      if (defaults === null) {
        setError(
          target.projectId === undefined
            ? gt`No provider is ready. Set one up in Settings, then try again.`
            : gt`No provider is ready for this project. Set one up in Settings, then try again.`,
        );
        return;
      }
      setError(null);
      setBusy(true);
      const result = await createAssistant({
        environmentId: target.environmentId,
        input: {
          threadId,
          title,
          creationSource: "web",
          ...defaults,
        },
      });
      if (result._tag === "Failure") {
        setBusy(false);
        if (!isAtomCommandInterrupted(result)) {
          setError(
            thrownErrorMessage(squashAtomCommandFailure(result), messages) ??
              gt`An error occurred.`,
          );
        }
        return;
      }
      // The reply arrives before the shell stream, and the route sends an unlisted thread home.
      await waitForThreadShell(threadRef);
    }
    close();
    await navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(threadRef),
    });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogPopup className="sm:max-w-md">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              <T>New assistant</T>
            </DialogTitle>
            <DialogDescription>
              <T>An assistant keeps its name and stays in your list until you archive it.</T>
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <Input
              aria-label={gt`Assistant name`}
              autoFocus
              placeholder={gt`Assistant name`}
              value={name}
              disabled={busy}
              onChange={(event) => setName(event.target.value)}
            />
            {error ? (
              <p role="alert" className="mt-3 text-destructive text-sm">
                {error}
              </p>
            ) : null}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              <T>Cancel</T>
            </Button>
            <Button type="submit" disabled={busy || title.length === 0}>
              <T>Create assistant</T>
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
