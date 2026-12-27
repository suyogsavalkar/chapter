import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  ASSISTANT_HEARTBEAT_LABELS,
  ASSISTANT_ROLE_SUMMARIES,
} from "@t3tools/client-runtime/assistant-brain";
import {
  ASSISTANT_COVER_ROLE_LABELS,
  ASSISTANT_COVER_ROLES,
  canEditAssistantCover,
} from "@t3tools/client-runtime/assistant-cover";
import {
  EMPTY_NEW_ASSISTANT_FORM,
  NEW_ASSISTANT_HEARTBEAT_OPTIONS,
  NEW_ASSISTANT_NAME_MAX_LENGTH,
  newAssistantBrainInput,
  newAssistantCover,
  newAssistantCoverInput,
  type NewAssistantForm,
  newAssistantLook,
  resolveNewAssistantModel,
} from "@t3tools/client-runtime/state/new-assistant-form";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import { type ReactNode, useId, useState } from "react";
import { create } from "zustand";

import { useComposerDraftStore } from "../composerDraftStore";
import { useClientSettings } from "../hooks/useSettings";
import {
  listNewAssistantProviders,
  type NewAssistantTarget,
  readNewAssistantDefaults,
} from "../lib/newAssistant";
import { newThreadId } from "../lib/utils";
import { readThreadShell, waitForThreadShell } from "../state/entities";
import { environmentServerConfigsAtom } from "../state/server";
import { threadEnvironment } from "../state/threads";
import { useOrchestrationCommand } from "../state/use-orchestration-command";
import { buildThreadRouteParams } from "../threadRoutes";
import { AssistantCoverAvatar } from "./assistant/AssistantCoverAvatar";
import { NewAssistantModelFields } from "./assistant/NewAssistantModelFields";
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
import { Label } from "./ui/label";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "./ui/select";
import { Textarea } from "./ui/textarea";
import { stackedThreadToast, toastManager } from "./ui/toast";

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

/** Leaves the instructions unsent in the assistant's composer, unless something is there already. */
function draftInstructions(threadRef: ScopedThreadRef, instructions: string) {
  const text = instructions.trim();
  const drafts = useComposerDraftStore.getState();
  if (text !== "" && !drafts.getComposerDraft(threadRef)?.prompt) drafts.setPrompt(threadRef, text);
}

function NewAssistantDialog({ request, close }: { request: Request; close: () => void }) {
  const gt = useGT();
  const messages = useMessages();
  const navigate = useNavigate();
  const createAssistant = useOrchestrationCommand(threadEnvironment.createAssistant, {
    reportFailure: false,
  });
  const nameId = useId();
  const instructionsId = useId();
  const config = useAtomValue(environmentServerConfigsAtom).get(request.target.environmentId);
  const clientSettings = useClientSettings();
  const [form, setForm] = useState(EMPTY_NEW_ASSISTANT_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = (change: Partial<NewAssistantForm>) =>
    setForm((current) => ({ ...current, ...change }));
  const title = form.name.trim();
  const look = newAssistantLook(form);
  const providers = config ? listNewAssistantProviders(request.target, config, clientSettings) : [];
  const targetDefaults = readNewAssistantDefaults(request.target, config);
  const shown = resolveNewAssistantModel({
    form,
    providers,
    defaultSelection: targetDefaults?.modelSelection ?? null,
  });
  // No project also covers one started from Scratch, which gets a folder of its own too.
  const hasOwnFolder = targetDefaults !== null && targetDefaults.projectId === undefined;
  const brain = hasOwnFolder ? newAssistantBrainInput(form, config?.environment.capabilities) : {};
  const hasBrain = brain.role !== undefined;
  const heartbeat = NEW_ASSISTANT_HEARTBEAT_OPTIONS.find(
    (option) => option.heartbeatEveryMs === form.heartbeatEveryMs,
  );

  const submit = async () => {
    if (busy || title.length === 0) return;
    const { target, threadId } = request;
    const threadRef = scopeThreadRef(target.environmentId, threadId);
    // Read again, since a provider can run out of usage while the dialog is open.
    const defaults = readNewAssistantDefaults(target);
    const { selection } = resolveNewAssistantModel({
      form,
      providers,
      defaultSelection: defaults?.modelSelection ?? null,
    });
    const canCreate = defaults !== null && selection !== null;
    // An earlier attempt can have reached the server without its reply reaching this client.
    const isCreated = readThreadShell(threadRef) !== null;
    if (!canCreate && !isCreated) {
      setError(
        target.projectId === undefined
          ? gt`No provider is ready. Set one up in Settings, then try again.`
          : gt`No provider is ready for this project. Set one up in Settings, then try again.`,
      );
      return;
    }
    // With a folder of its own, asking again adds what that attempt left out. In a project there is
    // nothing to add, and the server refuses an id it knows.
    if (canCreate && (!isCreated || defaults.projectId === undefined)) {
      setError(null);
      setBusy(true);
      const result = await createAssistant({
        environmentId: target.environmentId,
        input: {
          threadId,
          title,
          creationSource: "web",
          ...defaults,
          modelSelection: selection,
          ...newAssistantCoverInput(form, config?.environment.capabilities),
          ...brain,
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
      if (result.value.heartbeatError !== undefined) {
        toastManager.add(
          stackedThreadToast({
            type: "warning",
            title: gt`Could not start active heartbeat`,
            description: result.value.heartbeatError,
          }),
        );
      }
      // The reply arrives before the shell stream, and the route sends an unlisted thread home.
      await waitForThreadShell(threadRef);
    }
    // Its role file has them already, so a draft would send them a second time.
    if (!hasBrain) draftInstructions(threadRef, form.instructions);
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
            <div className="grid gap-4">
              <div className="flex justify-center">
                <AssistantCoverAvatar
                  cover={newAssistantCover(form)}
                  name={
                    title || gt({ context: "lettering on a cover with no name yet" })`Assistant`
                  }
                  size={94}
                  alt={gt`Cover preview`}
                />
              </div>
              <Field
                label={
                  <Label htmlFor={nameId}>
                    <T context="an assistant's name">Name</T>
                  </Label>
                }
              >
                <Input
                  id={nameId}
                  aria-label={gt`Assistant name`}
                  autoFocus
                  required
                  maxLength={NEW_ASSISTANT_NAME_MAX_LENGTH}
                  placeholder={gt({ context: "example of an assistant's name" })`VC Scout`}
                  value={form.name}
                  disabled={busy}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </Field>
              {canEditAssistantCover(config?.environment.capabilities) ? (
                <Field
                  label={
                    <FieldTitle>
                      <T>Suggested look</T>
                    </FieldTitle>
                  }
                  hint={hasBrain ? messages(ASSISTANT_ROLE_SUMMARIES[look]) : undefined}
                >
                  <Select
                    value={look}
                    items={ASSISTANT_COVER_ROLES.map((role) => ({
                      value: role,
                      label: messages(ASSISTANT_COVER_ROLE_LABELS[role]),
                    }))}
                    disabled={busy}
                    onValueChange={(next) => {
                      if (next !== null) update({ look: next });
                    }}
                  >
                    <SelectTrigger aria-label={gt`Suggested look`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectPopup>
                      {ASSISTANT_COVER_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {messages(ASSISTANT_COVER_ROLE_LABELS[role])}
                        </SelectItem>
                      ))}
                    </SelectPopup>
                  </Select>
                </Field>
              ) : null}
              <Field
                label={
                  <FieldTitle>
                    <T>Provider and model</T>
                  </FieldTitle>
                }
              >
                <NewAssistantModelFields
                  providers={providers}
                  provider={shown.provider}
                  model={shown.model}
                  defaultModel={shown.defaultModel}
                  disabled={busy}
                  onChange={(provider, model) => update({ provider, model })}
                />
              </Field>
              {hasBrain ? (
                <Field
                  label={
                    <FieldTitle>
                      <T>Active heartbeat</T>
                    </FieldTitle>
                  }
                  hint={<T>How often the assistant wakes up to work toward its goal on its own.</T>}
                >
                  <Select
                    value={heartbeat?.preset ?? null}
                    items={NEW_ASSISTANT_HEARTBEAT_OPTIONS.map(({ preset }) => ({
                      value: preset,
                      label: messages(ASSISTANT_HEARTBEAT_LABELS[preset]),
                    }))}
                    disabled={busy}
                    onValueChange={(next) => {
                      const option = NEW_ASSISTANT_HEARTBEAT_OPTIONS.find(
                        ({ preset }) => preset === next,
                      );
                      if (option) update({ heartbeatEveryMs: option.heartbeatEveryMs });
                    }}
                  >
                    <SelectTrigger aria-label={gt`Active heartbeat`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectPopup>
                      {NEW_ASSISTANT_HEARTBEAT_OPTIONS.map(({ preset }) => (
                        <SelectItem key={preset} value={preset}>
                          {messages(ASSISTANT_HEARTBEAT_LABELS[preset])}
                        </SelectItem>
                      ))}
                    </SelectPopup>
                  </Select>
                </Field>
              ) : null}
              <Field
                label={
                  <Label htmlFor={instructionsId}>
                    <T>Instructions (optional)</T>
                  </Label>
                }
                hint={
                  hasBrain ? (
                    <T>Saved as the goal in the assistant's role file. You can edit it later.</T>
                  ) : (
                    <T>Waits in the chat as your first message, ready to edit and send.</T>
                  )
                }
              >
                <Textarea
                  id={instructionsId}
                  placeholder={gt`What should this assistant keep in mind?`}
                  value={form.instructions}
                  disabled={busy}
                  onChange={(event) => update({ instructions: event.target.value })}
                />
              </Field>
              {error ? (
                <p role="alert" className="text-destructive text-sm">
                  {error}
                </p>
              ) : null}
            </div>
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

function Field(props: {
  readonly label: ReactNode;
  readonly hint?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      {props.label}
      {props.children}
      {props.hint ? <p className="text-xs text-muted-foreground">{props.hint}</p> : null}
    </div>
  );
}

/** Names controls that carry a label of their own for screen readers. */
function FieldTitle(props: { readonly children: ReactNode }) {
  return <Label render={<span aria-hidden />}>{props.children}</Label>;
}
