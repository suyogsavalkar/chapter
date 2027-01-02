import { AuthProvidersManageScope, AuthTerminalOperateScope } from "@t3tools/contracts/auth";
import { type EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { isManagedDriverAllowed } from "@t3tools/contracts/managedPolicy";
import {
  type ProviderInstanceConfig,
  type ProviderInstanceId,
  ProviderDriverKind,
} from "@t3tools/contracts/providerInstance";
import type { ServerConfig, ServerProvider } from "@t3tools/contracts/server";
import { vendorCliInstallCommand } from "@t3tools/shared/vendorCliInstall";
import { codexCliSwitch } from "@t3tools/client-runtime/codex-cli-switch";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { resolveProviderInstanceDisplayName as agentName } from "@t3tools/client-runtime/state/provider-instance-display";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { welcomeAgentState } from "@t3tools/client-runtime/state/subscription-readiness";
import { Link } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { ChevronDownIcon, PlusIcon, TerminalIcon } from "lucide-react";
import { T, useGT, useMessages, Var, plural, part } from "gt-react";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { TYPOGRAPHY_ADVANCED_STORAGE_KEY } from "../../appearanceFonts";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { usePersistEnvironmentProviderInstanceMutation } from "../../hooks/useSettings";
import { resolveOnboardingProviderLoginCommand } from "../../onboarding/providerReadiness.logic";
import {
  isBrokenVersion,
  isFirstClassAgentDriver,
  welcomeGuidesSignIn,
} from "../../onboarding/welcomePage.logic";
import { openSetupAgent, welcomeSetupStep } from "../../onboarding/welcomeSetup.logic";
import { randomUUID } from "../../lib/utils";
import { useManagedPolicy } from "../../state/managedPolicy";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { serverEnvironment } from "../../state/server";
import { readEnvironmentScope, useEnvironmentScope } from "../../state/session";
import { terminalEnvironment } from "../../state/terminal";
import { useThreadRunningTerminalIds } from "../../state/terminalSessions";
import { useAtomCommand } from "../../state/use-atom-command";
import { withProviderEnabled } from "@t3tools/client-runtime/provider-instance-settings";
import { getProviderSummary } from "@t3tools/client-runtime/provider-status";
import { AddProviderInstanceDialog } from "../settings/AddProviderInstanceDialog";
import { useDesktopCliCommand } from "../settings/CliCommandSettingsRow";
import { TerminalViewport } from "../ThreadTerminalDrawer";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import {
  AgentRowLayout,
  ReadyMark,
  RowIcon,
  SetupAgentRow,
  useWelcomeSetup,
} from "./WelcomeAgentSetup";
import { ACPRegistryIcon } from "../Icons";
import { Button } from "../ui/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "../ui/collapsible";
import { toastManager } from "../ui/toast";
import { cn } from "../../lib/utils";
import {
  isImportSource,
  useWelcomeAgents,
  type WelcomeServerConfig,
} from "../../onboarding/useWelcomeAgents";
import { WelcomeSection } from "./WelcomeSection";

const AGENT_ONBOARDING_THREAD_ID = ThreadId.make("onboarding-agent-setup");

/** A bright first sentence and a muted second one, as on the phone's Welcome. */
function WelcomeHeadline({
  readyCount,
  label,
  action,
}: {
  readonly readyCount: number;
  // Another computer's name; the primary computer needs none.
  readonly label: string | null;
  // Sits at the end of the headline, such as Set up all.
  readonly action: ReactNode;
}) {
  const gt = useGT();
  const [bright, muted] =
    readyCount > 0
      ? [
          gt`You're set.`,
          gt`${plural(
            { count: readyCount },
            {
              one: part`${{ count: readyCount }} agent ready.`,
              other: part`${{ count: readyCount }} agents ready.`,
            },
          )}`,
        ]
      : [
          label === null
            ? gt`Set up your agents.`
            : gt`Set up your agents on ${{ computer: label }}.`,
          gt`Install, sign in, paste a code.`,
        ];
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        {bright} <span className="text-muted-foreground">{muted}</span>
      </h1>
      {action}
    </div>
  );
}

interface AgentTerminalSession {
  readonly environmentId: EnvironmentId;
  readonly providerInstanceId: ServerProvider["instanceId"];
  readonly agent: string;
  readonly cwd: string;
  readonly command: string;
  readonly keybindings: ServerConfig["keybindings"];
}

/**
 * What the setup terminal types for an agent: the vendor's install script, or the CLI's sign-in
 * once installed. Null when the agent has no such command.
 */
function terminalCommandFor(provider: ServerProvider, serverConfig: WelcomeServerConfig | null) {
  if (serverConfig === null) return null;
  const os = serverConfig.environment.platform.os;
  if (provider.installed) {
    return resolveOnboardingProviderLoginCommand(provider, serverConfig.settings, os);
  }
  return isFirstClassAgentDriver(provider.driver)
    ? vendorCliInstallCommand(provider.driver, os)
    : null;
}

const ACP_REGISTRY_DRIVER_KIND = ProviderDriverKind.make("acpRegistry");

/** The headline, with Set up all, and the agents: one guided agent open at a time. */
export function WelcomeAgentsSection({
  environmentId,
  label,
  isPrimary,
  setupInstanceId,
  firstRun = false,
  onImportSourceEnabled,
}: {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly isPrimary: boolean;
  readonly setupInstanceId: ProviderInstanceId | undefined;
  // The first-run step has its own headline and leaves out the tools for people who code.
  readonly firstRun?: boolean;
  // The project scan only reads agents that are on, so turning one on can find more history.
  readonly onImportSourceEnabled: () => void;
}) {
  const { serverConfig, checking, readyCount, firstClass, found, available } =
    useWelcomeAgents(environmentId);
  const guided = [...firstClass, ...found.filter(welcomeGuidesSignIn)];
  const unguided = found.filter((provider) => !welcomeGuidesSignIn(provider));
  const gt = useGT();
  const managedPolicy = useManagedPolicy(environmentId);
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  const persistProviderInstance = usePersistEnvironmentProviderInstanceMutation(environmentId);
  const canOperateTerminal = useEnvironmentScope(environmentId, AuthTerminalOperateScope);
  const canManageProviders = useEnvironmentScope(environmentId, AuthProvidersManageScope);
  const [terminalSession, setTerminalSession] = useState<AgentTerminalSession | null>(null);
  const [moreOpen, setMoreOpen] = useState<boolean | null>(null);
  const [addingProvider, setAddingProvider] = useState(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- asks the environment to refresh its provider list when the environment changes
  useEffect(() => {
    void refreshProviders({ environmentId, input: {} });
  }, [environmentId, refreshProviders]);

  // Opened once the finished checks find nothing, since adding an agent is then the task. A first
  // status can be wrong, so this waits for the checks, and a later check never closes it.
  if (moreOpen === null && !checking && found.length === 0 && firstClass.length === 0) {
    setMoreOpen(true);
  }
  const showMore = moreOpen ?? false;
  const acpAllowed =
    !firstRun && isManagedDriverAllowed(serverConfig?.managedPolicy, ACP_REGISTRY_DRIVER_KIND);
  const settings = serverConfig?.settings;
  const stateOf = (provider: ServerProvider) => welcomeAgentState(provider, settings);
  /** A ChatGPT account instance on the CLI; null for the others, and where it has to stay. */
  const onCodexCli = (provider: ServerProvider, instance: ProviderInstanceConfig | undefined) => {
    const offer =
      instance &&
      codexCliSwitch({
        instanceId: provider.instanceId,
        instance,
        provider,
        policy: managedPolicy,
      });
    return offer?.kind === "ready" ? offer.next : null;
  };
  const setupModeLocked = (provider: ServerProvider) =>
    onCodexCli(provider, settings?.providerInstances[provider.instanceId]) === null;
  const stepOf = (provider: ServerProvider) => {
    const step = welcomeSetupStep(provider, settings, setupModeLocked(provider));
    // With no sign-in command to type, such as Antigravity on an older server, Settings signs in.
    return step === "terminalSignIn" &&
      serverConfig !== null &&
      terminalCommandFor(provider, serverConfig) === null
      ? "done"
      : step;
  };
  // Other rows keep their instance's mode; only a guided row's Set up changes it.
  const terminalStepOf = (provider: ServerProvider) => {
    const step = welcomeSetupStep(provider, settings, true);
    return (step === "terminalInstall" || step === "terminalSignIn") &&
      terminalCommandFor(provider, serverConfig) !== null
      ? step
      : null;
  };
  // Set up reads the computer's latest config, since it can run long after a render.
  const readConfig = () => appAtomRegistry.get(serverEnvironment.configValueAtom(environmentId));

  const openTerminal = (provider: ServerProvider) => {
    const config = readConfig();
    const command = terminalCommandFor(provider, config);
    if (
      command === null ||
      config === null ||
      !readEnvironmentScope(environmentId, AuthTerminalOperateScope)
    ) {
      return;
    }
    setTerminalSession({
      environmentId,
      providerInstanceId: provider.instanceId,
      agent: agentName(provider),
      cwd: config.cwd,
      command,
      keybindings: config.keybindings,
    });
  };

  // Turn on only enables the agent; Set up also moves a ChatGPT account instance to the CLI.
  const turnOn = async (provider: ServerProvider, setUp: boolean) => {
    const config = readConfig();
    if (config === null) return false;
    const instance = config.settings.providerInstances[provider.instanceId] ?? {
      driver: provider.driver,
    };
    const result = await persistProviderInstance({
      operation: "upsert",
      instanceId: provider.instanceId,
      instance: withProviderEnabled(
        (setUp ? onCodexCli(provider, instance) : null) ?? instance,
        true,
      ),
    });
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        const cause = squashAtomCommandFailure(result);
        toastManager.add({
          type: "error",
          title: gt`Could not turn on ${{ agent: agentName(provider) }}`,
          ...(cause instanceof Error ? { description: cause.message } : {}),
        });
      }
      return false;
    }
    void refreshProviders({ environmentId, input: { instanceId: provider.instanceId } });
    if (isImportSource(provider.driver)) onImportSourceEnabled();
    return true;
  };

  // Closes the setup terminal only when it belongs to this agent.
  const closeTerminalFor = (instanceId: ProviderInstanceId) => {
    if (terminalSession?.providerInstanceId !== instanceId) return;
    setTerminalSession(null);
    void refreshProviders({ environmentId, input: {} });
  };

  const setup = useWelcomeSetup({
    environmentId,
    setupModeLocked,
    turnOn: (provider) => turnOn(provider, true),
    finished: (instanceId) =>
      guided.some(
        (provider) => provider.instanceId === instanceId && stepOf(provider) === "done",
      ) || unguided.some((provider) => provider.instanceId === instanceId),
    onCancel: closeTerminalFor,
  });
  const canSetUp = canManageProviders && serverConfig !== null;
  const toSetUp = guided.filter((provider) => stepOf(provider) !== "done");
  const needsWork = (instanceId: ProviderInstanceId) =>
    toSetUp.some((provider) => provider.instanceId === instanceId);
  const openId = openSetupAgent(setup.queue, needsWork);

  // A chat banner's Set up opens this page to set up its agent; that waits for the agent's status.
  const bannerSetupStartedRef = useRef(false);
  const bannerAgentListed = guided.some((provider) => provider.instanceId === setupInstanceId);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- starts the Set up a chat banner asked for once the agent's status has loaded
  useEffect(() => {
    if (bannerSetupStartedRef.current || setupInstanceId === undefined) return;
    if (!canSetUp || !bannerAgentListed) return;
    bannerSetupStartedRef.current = true;
    setup.start([setupInstanceId]);
  }, [bannerAgentListed, canSetUp, setup, setupInstanceId]);

  const settingsAction = (provider: ServerProvider, actionLabel: string) => (
    <Button
      size="xs"
      variant="outline"
      aria-label={gt`${{ action: actionLabel }}: ${{ agent: agentName(provider) }}`}
      render={
        <Link
          to="/settings/providers"
          search={{ environmentId, instanceId: provider.instanceId }}
        />
      }
    >
      {actionLabel}
    </Button>
  );

  // One action per agent, the same in the list and in the grid.
  const actionFor = (provider: ServerProvider) => {
    const state = stateOf(provider);
    const name = agentName(provider);
    if (state === "disabled") {
      return (
        <Button
          size="xs"
          variant="outline"
          aria-label={gt`Turn on: ${{ agent: name }}`}
          disabled={!canManageProviders || serverConfig === null}
          onClick={() => void turnOn(provider, false)}
        >
          <T>Turn on</T>
        </Button>
      );
    }
    // Settings updates a broken CLI the way it was installed, including a custom binary path.
    if (isBrokenVersion(provider))
      return settingsAction(provider, gt({ context: "verb, updates an agent CLI" })`Update`);
    const terminalStep = terminalStepOf(provider);
    if (terminalStep !== null) {
      return (
        <TerminalAction
          name={name}
          signIn={terminalStep === "terminalSignIn"}
          disabled={
            terminalSession?.providerInstanceId === provider.instanceId ||
            serverConfig === null ||
            !canOperateTerminal
          }
          onClick={() => openTerminal(provider)}
        />
      );
    }
    return settingsAction(
      provider,
      state === "signIn" ? gt`Sign in` : state === "attention" ? gt`Details` : gt`Set up`,
    );
  };

  const everyAgent = [...firstClass, ...found, ...available];
  // With rows above it, the fold only adds agents; alone, it is where setup starts.
  const listsAgents = firstClass.length > 0 || found.length > 0;
  const notes = [
    !canOperateTerminal && everyAgent.some((provider) => terminalStepOf(provider) !== null)
      ? firstRun
        ? gt`To connect a subscription, open Chapter on that computer.`
        : gt`This connection cannot control terminals.`
      : null,
    !canManageProviders &&
    (acpAllowed ||
      toSetUp.length > 0 ||
      everyAgent.some((provider) => stateOf(provider) === "disabled"))
      ? firstRun
        ? gt`To connect a subscription, open Chapter on that computer.`
        : gt`This connection cannot manage agents.`
      : null,
  ].filter((note, index, all) => note !== null && all.indexOf(note) === index);

  const rows = (
    <>
      {guided.map((provider) => (
        <SetupAgentRow
          key={provider.instanceId}
          environmentId={environmentId}
          environmentLabel={label}
          provider={provider}
          settings={settings}
          idleDetail={
            firstRun
              ? subscriptionHint(provider.driver, stateOf(provider) === "signIn", gt)
              : stateOf(provider) === "signIn"
                ? gt`Needs a sign-in`
                : gt`Not set up`
          }
          phase={stepOf(provider)}
          open={openId === provider.instanceId}
          waiting={
            openId !== provider.instanceId &&
            setup.queue.includes(provider.instanceId) &&
            needsWork(provider.instanceId)
          }
          primary={toSetUp[0] === provider && openId === null}
          canSetUp={canSetUp}
          terminalAvailable={
            canOperateTerminal && terminalCommandFor(provider, serverConfig) !== null
          }
          platform={serverConfig?.environment.platform.os ?? "unknown"}
          setup={setup}
          onOpenTerminal={() => openTerminal(provider)}
          settingsLink={(actionLabel) => settingsAction(provider, actionLabel)}
        />
      ))}
      {unguided.map((provider) => (
        <AgentRow
          key={provider.instanceId}
          provider={provider}
          state={stateOf(provider)}
          action={actionFor(provider)}
        />
      ))}
      {checking && firstClass.length === 0 && found.length === 0 ? (
        <p className="text-sm leading-10 text-muted-foreground">
          <T>
            Checking <Var>{label}</Var>…
          </T>
        </p>
      ) : null}
      {notes.map((note) => (
        <p key={note} className="pl-8 text-xs text-muted-foreground">
          {note}
        </p>
      ))}
      <Collapsible open={showMore} onOpenChange={setMoreOpen}>
        <CollapsibleTrigger className="group flex min-h-10 w-full items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          <RowIcon>
            <PlusIcon className="size-4" />
          </RowIcon>
          <span
            className={cn(
              "text-sm group-hover:text-foreground",
              listsAgents ? "text-muted-foreground" : "text-foreground",
            )}
          >
            {firstRun
              ? listsAgents
                ? gt`More AI subscriptions`
                : gt`Choose an AI subscription`
              : listsAgents
                ? gt`Add more agents`
                : gt`Set up an agent`}
          </span>
          {showMore ? null : <AgentLogoStack providers={available} acp={acpAllowed} />}
          <ChevronDownIcon className="ml-auto size-4 text-muted-foreground group-data-panel-open:rotate-180" />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
            {available.map((provider) => (
              <AgentRow
                key={provider.instanceId}
                provider={provider}
                state={stateOf(provider)}
                compact
                action={actionFor(provider)}
              />
            ))}
          </div>
          {acpAllowed ? (
            <div className="flex min-h-9 items-center gap-3">
              <RowIcon>
                <ACPRegistryIcon className="size-4" />
              </RowIcon>
              <span className="min-w-0 flex-1 text-sm text-muted-foreground">
                <T>More agents in the ACP Registry</T>
              </span>
              <Button
                size="xs"
                variant="outline"
                disabled={!canManageProviders}
                onClick={() => setAddingProvider(true)}
              >
                <T>Browse</T>
              </Button>
            </div>
          ) : null}
        </CollapsiblePanel>
      </Collapsible>
      {isPrimary && !firstRun ? <CliPathSetup /> : null}
      {terminalSession !== null ? (
        <AgentInstallTerminal
          key={`${terminalSession.environmentId}:${terminalSession.providerInstanceId}:${terminalSession.command}`}
          session={terminalSession}
          onCommandFinished={() =>
            void refreshProviders({
              environmentId,
              input: { instanceId: terminalSession.providerInstanceId },
            })
          }
          onClose={() => closeTerminalFor(terminalSession.providerInstanceId)}
        />
      ) : null}
      {addingProvider ? (
        <AddProviderInstanceDialog
          open
          environmentId={environmentId}
          environmentLabel={label}
          showMoreProviders
          onOpenChange={setAddingProvider}
          offerChatGptAccount={false}
          onCreated={(_instanceId, driver) => {
            void refreshProviders({ environmentId, input: {} });
            // A new Claude Code, Codex, or Pi instance can bring more history to import.
            if (isImportSource(driver)) onImportSourceEnabled();
          }}
        />
      ) : null}
    </>
  );
  if (firstRun) return rows;

  return (
    <>
      <WelcomeHeadline
        readyCount={readyCount}
        label={isPrimary ? null : label}
        action={
          toSetUp.length > 1 ? (
            <Button
              size="sm"
              variant="outline"
              disabled={
                !canSetUp || toSetUp.every((provider) => setup.queue.includes(provider.instanceId))
              }
              onClick={() => setup.start(toSetUp.map((provider) => provider.instanceId))}
            >
              <T>Set up all</T>
            </Button>
          ) : null
        }
      />
      <div className="mt-10 border-t border-border/60">
        <WelcomeSection title={gt`Agents`}>{rows}</WelcomeSection>
      </div>
    </>
  );
}

// The rows name each company's app, so this says which subscription it runs on.
function subscriptionHint(driver: string, needsSignIn: boolean, gt: ReturnType<typeof useGT>) {
  if (needsSignIn) {
    if (driver === "claudeAgent") return gt`Uses your Claude plan. Needs a sign-in.`;
    if (driver === "codex") return gt`Uses your ChatGPT plan. Needs a sign-in.`;
    if (driver === "antigravity") return gt`Uses Gemini with your Google account. Needs a sign-in.`;
    return gt`Needs a sign-in`;
  }
  if (driver === "claudeAgent") return gt`Uses your Claude plan. Not connected yet.`;
  if (driver === "codex") return gt`Uses your ChatGPT plan. Not connected yet.`;
  if (driver === "antigravity") return gt`Uses Gemini with your Google account. Not connected yet.`;
  return gt`Not connected yet`;
}

// A quiet preview of what the fold holds; the names are inside it.
function AgentLogoStack({
  providers,
  acp,
}: {
  readonly providers: ReadonlyArray<ServerProvider>;
  readonly acp: boolean;
}) {
  if (providers.length === 0 && !acp) return null;
  return (
    <span className="flex items-center gap-2 opacity-60 grayscale" aria-hidden>
      {providers.slice(0, 6).map((provider) => (
        <ProviderInstanceIcon
          key={provider.instanceId}
          driverKind={provider.driver}
          displayName={agentName(provider)}
          iconClassName="size-3.5"
        />
      ))}
      {acp ? <ACPRegistryIcon className="size-3.5" /> : null}
    </span>
  );
}

function TerminalAction({
  name,
  signIn,
  disabled,
  onClick,
}: {
  readonly name: string;
  readonly signIn: boolean;
  readonly disabled: boolean;
  readonly onClick: () => void;
}) {
  const gt = useGT();
  const label = signIn ? gt`Sign in` : gt`Install`;
  return (
    <Button
      size="xs"
      variant="outline"
      aria-label={gt`${{ action: label }}: ${{ agent: name }}`}
      disabled={disabled}
      onClick={onClick}
    >
      <TerminalIcon className="size-3.5" />
      {label}
    </Button>
  );
}

function AgentRow({
  provider,
  state,
  action,
  compact = false,
}: {
  readonly provider: ServerProvider;
  readonly state: ReturnType<typeof welcomeAgentState>;
  readonly action?: ReactNode;
  // A row in the "Add more agents" grid: the button carries the state, so no detail line.
  readonly compact?: boolean;
}) {
  const messages = useMessages();
  const brokenMessage = isBrokenVersion(provider)
    ? (provider.compatibilityAdvisory?.message ?? null)
    : null;
  const detail =
    compact || state === "ready" || state === "checking"
      ? null
      : state === "attention"
        ? (provider.unavailableReason ??
          brokenMessage ??
          provider.message ??
          getProviderSummary(provider, messages).headline)
        : (brokenMessage ?? getProviderSummary(provider, messages).headline);
  return (
    <AgentRowLayout
      provider={provider}
      compact={compact}
      detail={detail}
      trailing={
        state === "ready" ? (
          <ReadyMark />
        ) : state === "checking" ? (
          <span className="text-xs text-muted-foreground">
            <T>Checking…</T>
          </span>
        ) : (
          action
        )
      }
    />
  );
}

function AgentInstallTerminal({
  session,
  onCommandFinished,
  onClose,
}: {
  readonly session: AgentTerminalSession;
  readonly onCommandFinished: () => void;
  readonly onClose: () => void;
}) {
  const { agent, command, cwd, environmentId, keybindings, providerInstanceId } = session;
  const canOperateTerminal = useEnvironmentScope(environmentId, AuthTerminalOperateScope);
  const gt = useGT();
  const [advancedTypography] = useLocalStorage(
    TYPOGRAPHY_ADVANCED_STORAGE_KEY,
    false,
    Schema.Boolean,
  );
  const openTerminal = useAtomCommand(terminalEnvironment.open, { reportFailure: false });
  const writeTerminal = useAtomCommand(terminalEnvironment.write, { reportFailure: false });
  const closeTerminal = useAtomCommand(terminalEnvironment.close, { reportFailure: false });
  const setupQueueRef = useRef(Promise.resolve());
  const setupGenerationRef = useRef(0);
  const activeSetupGenerationRef = useRef<number | null>(null);
  const [terminalId] = useState(() => `onboarding-${providerInstanceId}-${randomUUID()}`);
  const threadRef = scopeThreadRef(environmentId, AGENT_ONBOARDING_THREAD_ID);
  const [setupAttempt, setSetupAttempt] = useState(0);
  const [setupState, setSetupState] = useState<
    "preparing" | "ready" | "openFailed" | "writeFailed"
  >("preparing");
  const terminalReady = setupState === "ready" || setupState === "writeFailed";
  const commandRunning = useThreadRunningTerminalIds({
    environmentId,
    threadId: AGENT_ONBOARDING_THREAD_ID,
  }).includes(terminalId);
  const commandStartedRef = useRef(false);
  const handleCommandFinished = useEffectEvent(onCommandFinished);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the shell stays open after an install or sign-in, so its command exiting is the only signal to check the agent again
  useEffect(() => {
    if (commandRunning) {
      commandStartedRef.current = true;
    } else if (commandStartedRef.current) {
      commandStartedRef.current = false;
      handleCommandFinished();
    }
  }, [commandRunning]);

  // StrictMode can finish a cancelled open after replacement setup; it must not close or pre-type into that
  // session.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- opens the setup PTY, types the command into it, and closes it on cleanup
  useEffect(() => {
    const generation = setupGenerationRef.current + 1;
    setupGenerationRef.current = generation;
    activeSetupGenerationRef.current = generation;
    // oxlint-disable-next-line react/set-state-in-effect -- A retry or a new command reopens the terminal, which shows as preparing until the open settles.
    setSetupState("preparing");

    setupQueueRef.current = setupQueueRef.current.then(async () => {
      if (activeSetupGenerationRef.current !== generation) return;
      if (!readEnvironmentScope(environmentId, AuthTerminalOperateScope)) {
        setSetupState("openFailed");
        return;
      }
      const opened = await openTerminal({
        environmentId,
        input: {
          threadId: AGENT_ONBOARDING_THREAD_ID,
          terminalId,
          cwd,
          providerInstanceId,
        },
      });
      if (opened._tag !== "Success") {
        if (activeSetupGenerationRef.current === generation) setSetupState("openFailed");
        return;
      }

      if (activeSetupGenerationRef.current !== generation) return;
      if (!readEnvironmentScope(environmentId, AuthTerminalOperateScope)) {
        setSetupState("writeFailed");
        return;
      }

      const wrote = await writeTerminal({
        environmentId,
        input: { threadId: AGENT_ONBOARDING_THREAD_ID, terminalId, data: command },
      });
      if (activeSetupGenerationRef.current !== generation) return;
      setSetupState(wrote._tag === "Success" ? "ready" : "writeFailed");
    });

    // Revocation leaves the PTY running; close only while terminal access remains.
    return () => {
      if (activeSetupGenerationRef.current === generation) {
        activeSetupGenerationRef.current = null;
      }
      setupQueueRef.current = setupQueueRef.current.then(async () => {
        if (!readEnvironmentScope(environmentId, AuthTerminalOperateScope)) return;
        await closeTerminal({
          environmentId,
          input: { threadId: AGENT_ONBOARDING_THREAD_ID, terminalId, deleteHistory: true },
        });
      });
    };
  }, [
    closeTerminal,
    command,
    cwd,
    environmentId,
    openTerminal,
    providerInstanceId,
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Retry bumps setupAttempt to open the terminal again.
    setupAttempt,
    terminalId,
    writeTerminal,
  ]);

  return (
    <div
      data-thread-terminal-drawer
      className="mt-4 overflow-hidden rounded-lg border border-border/70 bg-background text-foreground"
    >
      <div className="flex items-center justify-between border-b border-border/60 bg-background/60 px-3 py-1.5">
        <span className="text-2xs font-medium text-muted-foreground">
          {!canOperateTerminal ? (
            gt`This connection cannot control terminals.`
          ) : setupState === "writeFailed" ? (
            <T>
              Run{" "}
              <code className="rounded bg-muted px-1 font-mono">
                <Var>{command}</Var>
              </code>{" "}
              in this terminal.
            </T>
          ) : setupState === "ready" ? (
            gt`Review the command, then press Enter to run it.`
          ) : setupState === "openFailed" ? (
            gt`Could not open the setup terminal.`
          ) : (
            gt`Preparing command...`
          )}
        </span>
        <div className="flex items-center gap-1">
          {setupState === "openFailed" ? (
            <Button
              size="xs"
              variant="ghost"
              disabled={!canOperateTerminal}
              onClick={() => {
                if (readEnvironmentScope(environmentId, AuthTerminalOperateScope)) {
                  setSetupAttempt((value) => value + 1);
                }
              }}
            >
              <T>Retry</T>
            </Button>
          ) : null}
          <Button size="xs" variant="ghost-muted" onClick={onClose}>
            <T>Close</T>
          </Button>
        </div>
      </div>
      <div className="h-64">
        {terminalReady ? (
          <TerminalViewport
            threadRef={threadRef}
            threadId={AGENT_ONBOARDING_THREAD_ID}
            terminalId={terminalId}
            terminalLabel={gt`Set up ${{ agent }}`}
            cwd={cwd}
            providerInstanceId={providerInstanceId}
            advancedTypography={advancedTypography}
            onSessionExited={onClose}
            autoFocus
            visible
            keybindings={keybindings}
          />
        ) : null}
      </div>
    </div>
  );
}

/** The desktop app links `chapter` on a fresh install; this puts its folder on PATH when it is not. */
function CliPathSetup() {
  const { state, busy, run } = useDesktopCliCommand();
  const setup = state?.pathSetup;
  if (!setup) return null;
  return (
    <div className="flex min-h-10 items-center gap-3">
      <RowIcon>
        <TerminalIcon className="size-4" />
      </RowIcon>
      <p className="min-w-0 flex-1 text-sm text-muted-foreground">
        {setup.added ? (
          <T>
            Added to <Var>{setup.file}</Var>. Open a new terminal to use{" "}
            <code className="font-mono">chapter</code>.
          </T>
        ) : (
          <T>
            Use <code className="font-mono">chapter</code> from any terminal. Adds one line to{" "}
            <Var>{setup.file}</Var>.
          </T>
        )}
      </p>
      {setup.added ? null : (
        <Button size="xs" variant="outline" disabled={busy} onClick={() => run("addToPath")}>
          <T>Add to PATH</T>
        </Button>
      )}
    </div>
  );
}
