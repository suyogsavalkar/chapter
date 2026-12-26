import { suggestMcpServerName, type McpServerConfig } from "@t3tools/contracts/agentTools";
import type { McpGatewayServer } from "@t3tools/contracts/provider";
import type { ServerSettings, ServerSettingsPatch } from "@t3tools/contracts/settings";
import { parseUrl } from "@t3tools/shared/url";
import { msg, type Msg } from "gt-i18n";

import { draftOf, type McpServerDraft } from "./mcpServerForm.ts";
import { configOf, offersMcpSignIn, saveMcpServerPatch } from "./toolsSettings.ts";

export type OfficialConnectorCategory =
  | "productivity"
  | "engineering"
  | "communication"
  | "commerce";

/**
 * `oauth-auto`: Chapter signs in without the user registering anything.
 * `oauth-client`: the vendor only accepts a client the user registered with it.
 * `none`: the server is public and needs no sign-in.
 */
export type OfficialConnectorAuthMode = "oauth-auto" | "oauth-client" | "none";

/** A remote MCP server its own vendor hosts, offered as a preset. */
export interface OfficialConnector {
  /** Also the name its server is saved under, unless another server has it. */
  readonly id: string;
  readonly name: string;
  readonly description: string | Msg;
  readonly category: OfficialConnectorCategory;
  readonly url: string;
  readonly authMode: OfficialConnectorAuthMode;
  /** Behind the monogram when the server's own icon isn't known. */
  readonly accentColor: string;
  readonly monogram: string;
  /** Pre-filled OAuth issuer when the vendor hosts sign-in on another origin (e.g. Google). */
  readonly oauthIssuer?: string;
  /** Pre-filled OAuth token endpoint paired with `oauthIssuer`. */
  readonly oauthTokenEndpoint?: string;
  readonly setupHint?: string | Msg;
}

export const OFFICIAL_CONNECTOR_CATEGORY_LABELS: Readonly<
  Record<OfficialConnectorCategory, string | Msg>
> = {
  productivity: msg({ context: "connector category" })`Productivity`,
  engineering: msg({ context: "connector category" })`Engineering`,
  communication: msg({ context: "connector category" })`Communication`,
  commerce: msg({ context: "connector category" })`Commerce`,
};

const GOOGLE_OAUTH_DEFAULTS = {
  oauthIssuer: "https://accounts.google.com",
  oauthTokenEndpoint: "https://oauth2.googleapis.com/token",
} as const;

const GOOGLE_SETUP_HINT = msg(
  "In Google Cloud, enable the service's API and its Workspace MCP service. Then create a Desktop app OAuth client with “Use this client for an AI-powered agent” selected and enter its client ID and secret. Google's issuer and token endpoint are filled in for you.",
);

export const OFFICIAL_CONNECTORS: ReadonlyArray<OfficialConnector> = [
  {
    id: "linear",
    name: "Linear",
    description: msg("Find, create and update issues, projects and comments."),
    category: "productivity",
    url: "https://mcp.linear.app/mcp",
    authMode: "oauth-auto",
    accentColor: "#5E6AD2",
    monogram: "Li",
  },
  {
    id: "notion",
    name: "Notion",
    description: msg("Search, read and update pages and databases."),
    category: "productivity",
    url: "https://mcp.notion.com/mcp",
    authMode: "oauth-auto",
    accentColor: "#191919",
    monogram: "No",
  },
  {
    id: "atlassian",
    name: "Atlassian",
    description: msg("Work with Jira issues and Confluence pages."),
    category: "productivity",
    url: "https://mcp.atlassian.com/v2/mcp",
    authMode: "oauth-auto",
    accentColor: "#0052CC",
    monogram: "At",
  },
  {
    id: "google-calendar",
    name: "Google Calendar",
    description: msg("Check availability and manage events."),
    category: "productivity",
    url: "https://calendarmcp.googleapis.com/mcp/v1",
    authMode: "oauth-client",
    accentColor: "#4285F4",
    monogram: "Gc",
    ...GOOGLE_OAUTH_DEFAULTS,
    setupHint: GOOGLE_SETUP_HINT,
  },
  {
    id: "figma",
    name: "Figma",
    description: msg("Bring designs, components and variables into your work."),
    category: "engineering",
    url: "https://mcp.figma.com/mcp",
    authMode: "oauth-auto",
    accentColor: "#F24E1E",
    monogram: "Fi",
  },
  {
    id: "github",
    name: "GitHub",
    description: msg("Work with repositories, issues and pull requests."),
    category: "engineering",
    url: "https://api.githubcopilot.com/mcp/",
    authMode: "oauth-client",
    accentColor: "#24292F",
    monogram: "Gh",
    oauthIssuer: "https://github.com/login/oauth",
    oauthTokenEndpoint: "https://github.com/login/oauth/access_token",
    setupHint: msg(
      "Create a GitHub OAuth app and enter its client ID and secret. GitHub's issuer and token endpoint are filled in for you. To use a personal access token instead, switch Client registration to Automatic and add an Authorization header.",
    ),
  },
  {
    id: "sentry",
    name: "Sentry",
    description: msg("Investigate errors and performance issues."),
    category: "engineering",
    url: "https://mcp.sentry.dev/mcp",
    authMode: "oauth-auto",
    accentColor: "#362D59",
    monogram: "Se",
  },
  {
    id: "vercel",
    name: "Vercel",
    description: msg("Check projects, deployments and logs."),
    category: "engineering",
    url: "https://mcp.vercel.com",
    authMode: "oauth-auto",
    accentColor: "#000000",
    monogram: "Ve",
  },
  {
    id: "supabase",
    name: "Supabase",
    description: msg("Manage projects, databases and queries."),
    category: "engineering",
    url: "https://mcp.supabase.com/mcp",
    authMode: "oauth-auto",
    accentColor: "#3ECF8E",
    monogram: "Su",
  },
  {
    id: "cloudflare",
    name: "Cloudflare",
    description: msg("Search Cloudflare's developer documentation."),
    category: "engineering",
    url: "https://docs.mcp.cloudflare.com/mcp",
    authMode: "none",
    accentColor: "#F38020",
    monogram: "Cf",
  },
  {
    id: "gmail",
    name: "Gmail",
    description: msg("Read, compose, manage and delete Gmail messages."),
    category: "communication",
    url: "https://gmailmcp.googleapis.com/mcp/v1",
    authMode: "oauth-client",
    accentColor: "#EA4335",
    monogram: "Gm",
    ...GOOGLE_OAUTH_DEFAULTS,
    setupHint: GOOGLE_SETUP_HINT,
  },
  {
    id: "stripe",
    name: "Stripe",
    description: msg("Look up customers, payments and subscriptions."),
    category: "commerce",
    url: "https://mcp.stripe.com",
    authMode: "oauth-auto",
    accentColor: "#635BFF",
    monogram: "St",
  },
];

/** An `https://` address in one spelling, to compare servers by; null for any other address. */
export function canonicalConnectorUrl(url: string): string | null {
  const parsed = parseUrl(url.trim());
  // An address with userinfo carries its own credential, so it isn't the vendor's plain one.
  if (parsed?.protocol !== "https:" || parsed.username !== "" || parsed.password !== "") {
    return null;
  }
  const query = parsed.search === "?" ? "" : parsed.search;
  const hash = parsed.hash === "#" ? "" : parsed.hash;
  return `${parsed.origin.toLowerCase()}${parsed.pathname.replace(/\/$/, "")}${query}${hash}`;
}

export function officialConnectorToConfig(connector: OfficialConnector): McpServerConfig {
  return { enabled: true, transport: { type: "http", url: connector.url, headers: [] } };
}

/** The name to save a connector under: its server's when it has one, else a free one. */
export function nextConnectorServerName(
  connector: OfficialConnector,
  configs: Readonly<Record<string, McpServerConfig>>,
): string {
  return (
    configuredServerName(connector, configs) ??
    suggestMcpServerName(connector.id, new Set(Object.keys(configs)))
  );
}

/**
 * Adds a connector's server. Where the environment supports it, the save fails instead of replacing
 * a server that another client added under the same name in the meantime.
 */
export const addConnectorPatch = (
  name: string,
  config: McpServerConfig,
  supportsAddIfAbsent: boolean,
): ServerSettingsPatch =>
  supportsAddIfAbsent
    ? { addMcpServer: { name, server: config } }
    : saveMcpServerPatch(name, config, undefined);

/**
 * A new server's form, filled in as far as the connector allows. `configs` are the environment's
 * servers, whose names the draft avoids.
 */
export function officialConnectorToDraft(
  connector: OfficialConnector,
  configs?: Readonly<Record<string, McpServerConfig>>,
): McpServerDraft {
  const draft = draftOf(
    configs === undefined ? connector.id : nextConnectorServerName(connector, configs),
    officialConnectorToConfig(connector).transport,
  );
  return {
    ...draft,
    oauth: {
      ...draft.oauth,
      manual: connector.authMode === "oauth-client",
      issuer: connector.oauthIssuer ?? draft.oauth.issuer,
      tokenEndpoint: connector.oauthTokenEndpoint ?? draft.oauth.tokenEndpoint,
    },
  };
}

/** With `url`, the connector at that address, whatever the server is called; else the one named `name`. */
export function findOfficialConnector(name: string, url?: string): OfficialConnector | undefined {
  if (url === undefined) return OFFICIAL_CONNECTORS.find((connector) => connector.id === name);
  const address = canonicalConnectorUrl(url);
  return address === null
    ? undefined
    : OFFICIAL_CONNECTORS.find((connector) => canonicalConnectorUrl(connector.url) === address);
}

/** Whether the server carries its own credential, so agents reach it without Chapter's sign-in. */
export const hasExplicitAuthHeader = ({ transport }: McpServerConfig): boolean =>
  transport.type === "http" &&
  transport.headers.some(({ name }) => name.trim().toLowerCase() === "authorization");

/**
 * `configured`: added, but Chapter holds no sign-in it can use and none is known to be missing: the
 * server wants none, has its own Authorization header, or the MCP gateway can't serve it.
 */
export type OfficialConnectorStatus =
  | "available"
  | "connected"
  | "needs-sign-in"
  | "disabled"
  | "unreachable"
  | "configured";

function connectorStatus(
  config: McpServerConfig,
  gatewayServer: McpGatewayServer | null,
): OfficialConnectorStatus {
  // A server that's turned off can still hold a sign-in, but agents don't get it.
  if (!config.enabled) return "disabled";
  if (gatewayServer?.signIn === "unreachable") return "unreachable";
  // Sign-ins only work through the gateway, whether Chapter holds one or not.
  if (gatewayServer === null || gatewayServer.unavailable !== undefined) return "configured";
  switch (gatewayServer.signIn) {
    case "signed-in":
      return "connected";
    case "signed-out":
      return hasExplicitAuthHeader(config) ? "configured" : "needs-sign-in";
    case "no-sign-in":
      return "configured";
  }
}

/**
 * The saved server that stands for a connector: one at its address, by preference under its id. A
 * name alone proves nothing, since any server can be saved as `linear`.
 */
function configuredServerName(
  connector: OfficialConnector,
  configs: Readonly<Record<string, McpServerConfig>>,
): string | undefined {
  const address = canonicalConnectorUrl(connector.url);
  const names = Object.entries(configs).flatMap(([name, { transport }]) =>
    address !== null &&
    transport.type === "http" &&
    canonicalConnectorUrl(transport.url) === address
      ? [name]
      : [],
  );
  return names.includes(connector.id) ? connector.id : names[0];
}

export function resolveOfficialConnectorState(
  connector: OfficialConnector,
  configs: Readonly<Record<string, McpServerConfig>>,
  gatewayServers: ReadonlyArray<McpGatewayServer>,
): {
  readonly status: OfficialConnectorStatus;
  readonly serverName: string | null;
  readonly config: McpServerConfig | null;
  readonly gatewayServer: McpGatewayServer | null;
} {
  const serverName = configuredServerName(connector, configs);
  const config = serverName === undefined ? undefined : configOf(configs, serverName);
  if (serverName === undefined || config === undefined) {
    return { status: "available", serverName: null, config: null, gatewayServer: null };
  }
  const gatewayServer = gatewayServers.find((server) => server.name === serverName) ?? null;
  return {
    status: connectorStatus(config, gatewayServer),
    serverName,
    config,
    gatewayServer,
  };
}

export function filterOfficialConnectors(
  connectors: ReadonlyArray<OfficialConnector>,
  query: string,
  translate: (message: string | Msg) => string,
): ReadonlyArray<OfficialConnector> {
  const needle = query.trim().toLowerCase();
  if (needle === "") return connectors;
  return connectors.filter((connector) =>
    [
      connector.name,
      connector.id,
      connector.url,
      connector.category,
      translate(connector.description),
    ].some((text) => text.toLowerCase().includes(needle)),
  );
}

/** The first of these found on any environment speaks for the connector. */
const CONNECTOR_SUMMARY_ORDER: ReadonlyArray<OfficialConnectorStatus> = [
  "connected",
  "needs-sign-in",
  "unreachable",
  "configured",
  "disabled",
];

export interface OfficialConnectorSummary {
  /** `loading`: no environment has sent its settings, so whether it's added isn't known. */
  readonly status: OfficialConnectorStatus | "loading";
  /** The server to open for it; null while none is added. */
  readonly serverName: string | null;
  /** Every name it has where it's in `status`: environments can save it under different ones. */
  readonly serverNames: ReadonlyArray<string>;
  readonly icon: string | undefined;
  /** How many environments are in `status` under `serverName`. */
  readonly count: number;
  /** How many environments are in `status` under any name. */
  readonly totalMatching: number;
  /** Whether the user can sign in to `serverName` from here. */
  readonly canSignIn: boolean;
}

/** What a summary reads of an environment; `ToolsEnvironment` has it all. */
export interface OfficialConnectorEnvironment {
  readonly settings: Pick<ServerSettings, "mcpServers"> | null;
  readonly gateway: {
    readonly data?: { readonly servers: ReadonlyArray<McpGatewayServer> } | null | undefined;
  };
  /** Whether this connection may sign in there; assumed when absent. */
  readonly canManage?: boolean;
}

/** One state for a connector that each environment may have added, or not, by itself. */
export function summarizeOfficialConnector(
  connector: OfficialConnector,
  environments: ReadonlyArray<OfficialConnectorEnvironment>,
): OfficialConnectorSummary {
  const states = environments.flatMap(({ settings, gateway, canManage }) => {
    if (settings === null) return [];
    const state = resolveOfficialConnectorState(
      connector,
      settings.mcpServers,
      gateway.data?.servers ?? [],
    );
    const canSignIn =
      state.status === "needs-sign-in" &&
      canManage !== false &&
      state.gatewayServer !== null &&
      offersMcpSignIn(state.gatewayServer);
    return [{ ...state, canSignIn }];
  });
  const status =
    CONNECTOR_SUMMARY_ORDER.find((candidate) =>
      states.some((state) => state.status === candidate),
    ) ?? (states.length === 0 ? "loading" : "available");
  const matching = states.filter((state) => state.status === status);
  // Under different names, open the server the user can act on.
  const chosen = matching.find((state) => state.canSignIn) ?? matching[0];
  const serverName = chosen?.serverName ?? null;
  return {
    status,
    serverName,
    serverNames: [...new Set(matching.flatMap((state) => state.serverName ?? []))],
    icon: states.find((state) => state.gatewayServer?.icon !== undefined)?.gatewayServer?.icon,
    count: matching.filter((state) => state.serverName === serverName).length,
    totalMatching: matching.length,
    canSignIn: chosen?.canSignIn ?? false,
  };
}
