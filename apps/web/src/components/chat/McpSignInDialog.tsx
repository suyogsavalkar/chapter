import { RegistryContext, useAtomSubscribe } from "@effect/atom-react";
import { gatewaySignInConfirmed, matchesMcpSignIn } from "@t3tools/client-runtime/state/server";
import type {
  EnvironmentId,
  ProjectId,
  ProviderThreadId,
  ThreadId,
} from "@t3tools/contracts/baseSchemas";
import type { ProviderMcpSignInStartResult } from "@t3tools/contracts/provider";
import { T, useGT } from "gt-react";
import { CheckIcon, ChevronRightIcon, CopyIcon, ExternalLinkIcon } from "lucide-react";
import { useContext, useEffect, useEffectEvent, useId, useRef, useState } from "react";

import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { ensureLocalApi } from "../../localApi";
import { useAtomCommand } from "../../state/use-atom-command";
import { serverEnvironment } from "../../state/server";
import { readProviderAuthCallbackMode } from "../settings/providerSignInRouting";
import { Button, InlineButton } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { toastManager } from "../ui/toast";

type McpSignInStep<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly message: string };

type SignIn =
  | { readonly phase: "starting" }
  | { readonly phase: "failed"; readonly message: string }
  | {
      readonly phase: "ready" | "finishing";
      readonly url: string;
      readonly loopbackId: string | undefined;
      readonly automatic: boolean;
    };

export function useMcpSignInDialog(
  environmentId: EnvironmentId,
  options: {
    readonly server: string;
    readonly threadId?: ThreadId;
    readonly providerThreadId?: ProviderThreadId;
    readonly projectId?: ProjectId | undefined;
    readonly start: () => Promise<
      McpSignInStep<Pick<ProviderMcpSignInStartResult, "authorizationUrl" | "loopbackId">>
    >;
    readonly complete: (callbackUrl: string) => Promise<McpSignInStep<unknown>>;
  } | null,
) {
  const gt = useGT();
  const registry = useContext(RegistryContext);
  const cancel = useAtomCommand(serverEnvironment.mcpSignInCancel, { reportFailure: false });
  const cancelPending = useRef<(() => void) | null>(null);
  const formId = useId();
  const { copyToClipboard, isCopied } = useCopyToClipboard();
  const [signIn, setSignIn] = useState<SignIn | null>(null);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [manual, setManual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A second thread may report the same failure while the browser is open.
  const [active, setActive] = useState<typeof options>(null);
  const attempt = useRef(0);
  const waiting = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- navigating away before the RPC answers must not launch a browser
  useEffect(
    () => () => {
      attempt.current += 1;
      cancelPending.current?.();
      cancelPending.current = null;
    },
    [],
  );

  const close = () => {
    waiting.current = false;
    attempt.current += 1;
    cancelPending.current?.();
    cancelPending.current = null;
    setSignIn(null);
    setActive(null);
    setCallbackUrl("");
  };
  const done = (server: string) => {
    if (!waiting.current) return;
    cancelPending.current = null;
    close();
    toastManager.add({ type: "success", title: gt`Signed in to ${{ server }}` });
  };
  const page = signIn?.phase === "ready" || signIn?.phase === "finishing" ? signIn : null;
  useAtomSubscribe(serverEnvironment.mcpSignInChangeAtom(environmentId), (change) => {
    if (
      !waiting.current ||
      !change ||
      !active ||
      !matchesMcpSignIn(change, active, page?.loopbackId)
    )
      return;
    if (change.kind === "failed") {
      attempt.current += 1;
      cancelPending.current = null;
      setSignIn({ phase: "failed", message: change.detail });
      setError(null);
    } else {
      done(active.server);
    }
  });
  const confirmed = useEffectEvent(() => {
    if (active) done(active.server);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a reconnect or a different client can confirm the sign-in through the gateway listing
  useEffect(() => {
    if (!active || active.threadId !== undefined) return;
    const { projectId } = active;
    return registry.subscribe(
      serverEnvironment.mcpGatewayServers({
        environmentId,
        input: projectId === undefined ? {} : { projectId },
      }),
      (result) => {
        if (gatewaySignInConfirmed(result, active)) confirmed();
      },
    );
  }, [active, environmentId, registry]);

  const openPage = async (url: string) => {
    const current = attempt.current;
    setError(null);
    await ensureLocalApi()
      .shell.openExternal(url)
      .catch(() => {
        if (current === attempt.current)
          setError(gt`Could not open the sign-in page. Try again or copy the link.`);
      });
  };
  const begin = async () => {
    const flow = active ?? options;
    if (!flow) return;
    const current = ++attempt.current;
    waiting.current = true;
    setActive(flow);
    setSignIn({ phase: "starting" });
    setError(null);
    setCallbackUrl("");
    const result = await flow.start();
    const id = result.ok ? result.value.loopbackId : undefined;
    const stop =
      id === undefined ? null : () => void cancel({ environmentId, input: { loopbackId: id } });
    if (current !== attempt.current) {
      stop?.();
      return;
    }
    cancelPending.current = stop;
    if (!result.ok) {
      setSignIn({ phase: "failed", message: result.message });
      return;
    }
    const { authorizationUrl, loopbackId } = result.value;
    if (authorizationUrl === null) {
      done(flow.server);
      return;
    }
    const automatic =
      loopbackId !== undefined && readProviderAuthCallbackMode(environmentId) === "server";
    setSignIn({ phase: "ready", url: authorizationUrl, loopbackId, automatic });
    setManual(!automatic);
    await openPage(authorizationUrl);
  };
  const finish = async () => {
    if (!active || page?.phase !== "ready" || callbackUrl.trim().length === 0) return;
    const current = attempt.current;
    setSignIn({ ...page, phase: "finishing" });
    setError(null);
    const result = await active.complete(callbackUrl.trim());
    if (current !== attempt.current) return;
    if (!result.ok) {
      setSignIn(page);
      setError(result.message);
    } else {
      done(active.server);
    }
  };

  const dialog = active && signIn && (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogPopup className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{gt`Sign in to ${{ server: active.server }}`}</DialogTitle>
          <DialogDescription aria-live="polite">
            {signIn.phase === "starting" ? (
              <T>Starting the sign-in…</T>
            ) : signIn.phase === "failed" ? (
              signIn.message
            ) : signIn.automatic ? (
              <T>Approve access in your browser. This window will close automatically.</T>
            ) : (
              <T>
                Approve access in your browser, then copy the address you land on and paste it here,
                even if the page doesn’t load.
              </T>
            )}
          </DialogDescription>
        </DialogHeader>
        {page && (
          <DialogPanel>
            <div className="grid gap-4">
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => void openPage(page.url)}>
                  <ExternalLinkIcon aria-hidden />
                  <T>Open sign-in page</T>
                </Button>
                <Button variant="ghost" size="sm" onClick={() => copyToClipboard(page.url)}>
                  {isCopied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
                  <T>Copy link</T>
                </Button>
              </div>
              {page.automatic && (
                <div className="text-xs">
                  <InlineButton
                    tone="muted"
                    aria-expanded={manual}
                    onClick={() => setManual(!manual)}
                  >
                    <ChevronRightIcon
                      aria-hidden
                      className={manual ? "size-3 rotate-90" : "size-3"}
                    />
                    <T>Approved on another device? Paste the redirect link</T>
                  </InlineButton>
                </div>
              )}
              {manual && (
                <form
                  id={formId}
                  onSubmit={(event) => {
                    event.preventDefault();
                    void finish();
                  }}
                >
                  <label className="grid gap-1.5 text-sm">
                    <T>Address of the page your browser opened</T>
                    <Input
                      inputMode="url"
                      autoComplete="off"
                      spellCheck={false}
                      value={callbackUrl}
                      maxLength={16_384}
                      disabled={page.phase === "finishing"}
                      onChange={(event) => setCallbackUrl(event.target.value)}
                    />
                  </label>
                </form>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive-foreground">
                  {error}
                </p>
              )}
            </div>
          </DialogPanel>
        )}
        <DialogFooter variant="bare">
          <Button variant="outline" onClick={close}>
            <T>Cancel</T>
          </Button>
          {signIn.phase === "failed" ? (
            <Button onClick={() => void begin()}>
              <T>Try again</T>
            </Button>
          ) : page && manual ? (
            <Button
              type="submit"
              form={formId}
              disabled={page.phase === "finishing" || callbackUrl.trim().length === 0}
            >
              <T>Finish sign-in</T>
            </Button>
          ) : null}
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );

  return { begin, dialog };
}
