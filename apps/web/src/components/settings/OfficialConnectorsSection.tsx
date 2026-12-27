import { useAtomValue } from "@effect/atom-react";
import {
  addConnectorPatch,
  filterOfficialConnectors,
  nextConnectorServerName,
  OFFICIAL_CONNECTOR_CATEGORY_LABELS,
  OFFICIAL_CONNECTORS,
  officialConnectorToConfig,
  resolveOfficialConnectorState,
  type OfficialConnector,
  type OfficialConnectorStatus,
} from "@t3tools/client-runtime/official-connectors";
import {
  configOf,
  offersMcpSignIn,
  saveMcpServerPatch,
} from "@t3tools/client-runtime/tools-settings";
import type { McpServerConfig } from "@t3tools/contracts/agentTools";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { McpGatewayServer } from "@t3tools/contracts/provider";
import { msg, T, useGT, useMessages, type Msg } from "gt-react";
import { PencilIcon, SearchIcon, XIcon } from "lucide-react";
import { type KeyboardEvent, useState } from "react";

import { cn } from "../../lib/utils";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { formatEnvironmentQueryError, useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { McpServerIcon } from "../McpServerIcon";
import { Button } from "../ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group";
import { Spinner } from "../ui/spinner";
import { toastManager } from "../ui/toast";
import { EditControl } from "./EditControl";
import { SettingsSection } from "./settingsLayout";

type ConnectorState = ReturnType<typeof resolveOfficialConnectorState>;

/** The MCP servers vendors host themselves, each added to the environment from its card. */
export function OfficialConnectorsSection({
  environmentId,
  configs,
  canManage,
  canEdit,
  editDisabledReason,
  addLockedReason,
  lockedReason,
  onSetUp,
  onEdit,
  onSignIn,
}: {
  readonly environmentId: EnvironmentId;
  /** The environment's own servers. */
  readonly configs: Readonly<Record<string, McpServerConfig>>;
  readonly canManage: boolean;
  readonly canEdit: boolean;
  readonly editDisabledReason: string | undefined;
  /** Why an administrator's policy keeps servers from being added, if it does. */
  readonly addLockedReason: string | undefined;
  readonly lockedReason: (name: string) => string | undefined;
  readonly onSetUp: (connector: OfficialConnector) => void;
  readonly onEdit: (name: string, config: McpServerConfig) => void;
  /** Starts the sign-in of a server in the environment's list, once the list has it. */
  readonly onSignIn: (name: string) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const gateway = useEnvironmentQuery(
    serverEnvironment.mcpGatewayServers({ environmentId, input: {} }),
    m,
  );
  const gatewayServers = gateway.data?.servers ?? [];
  const supportsAddIfAbsent = useAtomValue(
    serverEnvironment.configValueAtom(environmentId),
    (config) => config?.environment.capabilities.addMcpServerIfAbsent === true,
  );
  const supportsSetEnabled = useAtomValue(
    serverEnvironment.configValueAtom(environmentId),
    (config) => config?.environment.capabilities.setMcpServerEnabled === true,
  );
  const [query, setQuery] = useState("");
  const shown = filterOfficialConnectors(OFFICIAL_CONNECTORS, query, m);
  const disabledReason = canManage
    ? editDisabledReason
    : gt`This connection lacks permission to change settings on the selected environment.`;

  // Escape also closes Settings, so it only gets there once there is nothing to clear.
  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Escape") return;
    const composing = event.nativeEvent.isComposing || event.keyCode === 229;
    if (!composing && query === "") return;
    event.stopPropagation();
    if (composing) return;
    event.preventDefault();
    setQuery("");
  };

  return (
    <SettingsSection
      id="official-connectors"
      variant="plain"
      title={gt`Official connectors`}
      description={<T>Hosted by each service. Every agent in this environment gets them.</T>}
      headerAction={
        <div className="w-56 max-w-full">
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            {/* Native search inputs clear on Escape even during IME composition. */}
            <InputGroupInput
              size="sm"
              type="text"
              role="searchbox"
              enterKeyHint="search"
              spellCheck={false}
              autoComplete="off"
              aria-label={gt`Search connectors`}
              placeholder={gt`Search connectors`}
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              onKeyDown={handleSearchKeyDown}
            />
            {query === "" ? null : (
              <InputGroupAddon align="inline-end">
                <Button
                  size="icon-micro"
                  variant="ghost-muted"
                  aria-label={gt`Clear search`}
                  onClick={() => setQuery("")}
                >
                  <XIcon aria-hidden />
                </Button>
              </InputGroupAddon>
            )}
          </InputGroup>
        </div>
      }
    >
      {shown.length === 0 ? (
        <p role="status" className="px-4 py-6 text-center text-xs text-muted-foreground">
          <T>No connectors found</T>
        </p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-2">
          {shown.map((connector) => {
            const state = resolveOfficialConnectorState(connector, configs, gatewayServers);
            return (
              <OfficialConnectorCard
                key={connector.id}
                environmentId={environmentId}
                connector={connector}
                state={state}
                configs={configs}
                gatewayServers={gatewayServers}
                supportsAddIfAbsent={supportsAddIfAbsent}
                supportsSetEnabled={supportsSetEnabled}
                checking={gateway.isPending}
                canManage={canManage}
                canEdit={canEdit}
                disabledReason={disabledReason}
                lockedReason={
                  state.serverName === null
                    ? (addLockedReason ?? lockedReason(nextConnectorServerName(connector, configs)))
                    : lockedReason(state.serverName)
                }
                onSetUp={onSetUp}
                onEdit={onEdit}
                onSignIn={onSignIn}
              />
            );
          })}
        </ul>
      )}
    </SettingsSection>
  );
}

function OfficialConnectorCard({
  environmentId,
  connector,
  state,
  configs,
  gatewayServers,
  supportsAddIfAbsent,
  supportsSetEnabled,
  checking,
  canManage,
  canEdit,
  disabledReason,
  lockedReason,
  onSetUp,
  onEdit,
  onSignIn,
}: {
  readonly environmentId: EnvironmentId;
  readonly connector: OfficialConnector;
  readonly state: ConnectorState;
  readonly configs: Readonly<Record<string, McpServerConfig>>;
  readonly gatewayServers: ReadonlyArray<McpGatewayServer>;
  /** Whether the environment can refuse to replace a server another client just added. */
  readonly supportsAddIfAbsent: boolean;
  /** Whether the environment can switch a server on without a client's copy of its config. */
  readonly supportsSetEnabled: boolean;
  /** The environment is still looking at its servers. */
  readonly checking: boolean;
  readonly canManage: boolean;
  readonly canEdit: boolean;
  readonly disabledReason: string | undefined;
  readonly lockedReason: string | undefined;
  readonly onSetUp: (connector: OfficialConnector) => void;
  readonly onEdit: (name: string, config: McpServerConfig) => void;
  readonly onSignIn: (name: string) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const save = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  const { status, serverName, config, gatewayServer } = state;
  // The save can return before the new settings arrive, so this lasts until the server shows up.
  const [connecting, setConnecting] = useState(false);
  if (connecting && status !== "available") setConnecting(false);

  const connect = async () => {
    // Another client can add servers after this card rendered.
    const liveConfigs =
      appAtomRegistry.get(serverEnvironment.settingsValueAtom(environmentId))?.mcpServers ??
      configs;
    if (
      resolveOfficialConnectorState(connector, liveConfigs, gatewayServers).status !== "available"
    ) {
      setConnecting(false);
      return;
    }
    const name = nextConnectorServerName(connector, liveConfigs);
    setConnecting(true);
    const result = await save({
      environmentId,
      input: {
        patch: addConnectorPatch(name, officialConnectorToConfig(connector), supportsAddIfAbsent),
      },
    });
    if (result._tag === "Failure") {
      setConnecting(false);
      toastManager.add({
        type: "error",
        title: gt`Couldn't connect ${{ server: connector.name }}`,
        description: formatEnvironmentQueryError(result.cause, m),
      });
      return;
    }
    if (connector.authMode === "oauth-auto") {
      onSignIn(name);
      return;
    }
    toastManager.add({ type: "success", title: gt`Connected ${{ server: connector.name }}` });
  };

  const turnOn = async (name: string, saved: McpServerConfig) => {
    const liveConfig =
      configOf(
        appAtomRegistry.get(serverEnvironment.settingsValueAtom(environmentId))?.mcpServers ?? {},
        name,
      ) ?? saved;
    const result = await save({
      environmentId,
      input: {
        patch: supportsSetEnabled
          ? { setMcpServerEnabled: { name, enabled: true } }
          : saveMcpServerPatch(name, { ...liveConfig, enabled: true }, undefined),
      },
    });
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: gt`Couldn't turn on ${{ server: connector.name }}`,
        description: formatEnvironmentQueryError(result.cause, m),
      });
    }
  };

  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-xl border border-border/60 bg-card/40 p-3 shadow-xs/5 transition-colors hover:bg-muted/25">
      <div className="flex min-w-0 items-center gap-2.5">
        <ConnectorBadge connector={connector} icon={gatewayServer?.icon} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm leading-5 font-medium">{connector.name}</h3>
          <div className="truncate text-xs leading-4 text-muted-foreground">
            {status === "available" ? (
              m(OFFICIAL_CONNECTOR_CATEGORY_LABELS[connector.category])
            ) : status === "disabled" || gatewayServer !== null ? (
              <ConnectorStatus status={status} />
            ) : checking ? (
              <T>Checking…</T>
            ) : (
              m(OFFICIAL_CONNECTOR_CATEGORY_LABELS[connector.category])
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {status === "available" ? (
            <EditControl lockedReason={lockedReason} disabledReason={disabledReason}>
              {connector.authMode === "oauth-client" ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!canEdit}
                  aria-label={gt`Set up ${{ server: connector.name }}`}
                  onClick={() => onSetUp(connector)}
                >
                  <T context="verb, opens the form that adds a connector">Set up</T>
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!canEdit || connecting}
                  aria-busy={connecting}
                  aria-label={gt`Connect ${{ server: connector.name }}`}
                  onClick={() => void connect()}
                >
                  {connecting ? <Spinner size="sm" /> : null}
                  <T context="verb, adds a connector and signs in to it">Connect</T>
                </Button>
              )}
            </EditControl>
          ) : (
            <>
              {status === "needs-sign-in" &&
              canManage &&
              gatewayServer !== null &&
              offersMcpSignIn(gatewayServer) ? (
                <Button
                  size="sm"
                  aria-label={gt`Sign in to ${{ server: connector.name }}`}
                  onClick={() => onSignIn(gatewayServer.name)}
                >
                  <T>Sign in</T>
                </Button>
              ) : null}
              {serverName === null || config === null ? null : (
                <EditControl lockedReason={lockedReason} disabledReason={disabledReason}>
                  {status === "disabled" && canEdit && lockedReason === undefined ? (
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={gt`Turn ${{ server: connector.name }} back on for agents in Chapter`}
                      onClick={() => void turnOn(serverName, config)}
                    >
                      <T context="lets agents load an MCP server again">Turn on</T>
                    </Button>
                  ) : null}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    disabled={!canEdit}
                    aria-label={gt`Edit ${{ server: connector.name }}`}
                    onClick={() => onEdit(serverName, config)}
                  >
                    <PencilIcon aria-hidden />
                  </Button>
                </EditControl>
              )}
            </>
          )}
        </div>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{m(connector.description)}</p>
    </li>
  );
}

/** The server's own icon once the environment has found it, else the connector's monogram. */
function ConnectorBadge({
  connector,
  icon,
}: {
  readonly connector: OfficialConnector;
  readonly icon: string | undefined;
}) {
  if (icon !== undefined) {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-border/60 ring-inset">
        <McpServerIcon icon={icon} className="size-5" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ring-1 ring-border/60 ring-inset"
      // A tint, since several brands are near black and would vanish on a dark card.
      style={{
        backgroundColor: `color-mix(in srgb, ${connector.accentColor} 16%, transparent)`,
        color: `color-mix(in srgb, ${connector.accentColor} 40%, var(--contrast-foreground))`,
      }}
    >
      {connector.monogram}
    </span>
  );
}

const STATUS_DISPLAY: Readonly<
  Record<
    Exclude<OfficialConnectorStatus, "available">,
    { readonly label: string | Msg; readonly dot: string }
  >
> = {
  connected: { label: msg({ context: "connector status" })`Connected`, dot: "bg-success" },
  "needs-sign-in": {
    label: msg({ context: "connector status" })`Sign in needed`,
    dot: "bg-warning",
  },
  configured: {
    label: msg({ context: "connector status" })`Ready`,
    dot: "bg-muted-foreground/45",
  },
  disabled: {
    label: msg({ context: "connector status" })`Disabled`,
    dot: "bg-muted-foreground/30",
  },
  unreachable: {
    label: msg({ context: "connector status" })`Unreachable`,
    dot: "bg-destructive",
  },
};

function ConnectorStatus({
  status,
}: {
  readonly status: Exclude<OfficialConnectorStatus, "available">;
}) {
  const m = useMessages();
  const { label, dot } = STATUS_DISPLAY[status];
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", dot)} />
      <span className="truncate">{m(label)}</span>
    </span>
  );
}
