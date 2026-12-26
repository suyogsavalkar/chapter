import { McpServerName, type McpServerConfig } from "@t3tools/contracts/agentTools";
import type { McpGatewayServer } from "@t3tools/contracts/provider";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { draftConfig, draftProblem } from "./mcpServerForm.ts";
import {
  addConnectorPatch,
  canonicalConnectorUrl,
  filterOfficialConnectors,
  findOfficialConnector,
  nextConnectorServerName,
  OFFICIAL_CONNECTORS,
  officialConnectorToConfig,
  officialConnectorToDraft,
  resolveOfficialConnectorState,
  summarizeOfficialConnector,
  type OfficialConnectorEnvironment,
} from "./officialConnectors.ts";

const connector = (id: string) => {
  const found = findOfficialConnector(id);
  if (found === undefined) throw new Error(`No connector ${id}`);
  return found;
};

const http = (url: string, enabled = true): McpServerConfig => ({
  enabled,
  transport: { type: "http", url, headers: [] },
});

const stdio: McpServerConfig = {
  enabled: true,
  transport: { type: "stdio", command: "linear-mcp", args: [], env: [] },
};

describe("official connectors", () => {
  it("gives every preset a server name Chapter accepts and an address of its own", () => {
    const isServerName = Schema.is(McpServerName);
    expect(OFFICIAL_CONNECTORS.filter(({ id }) => !isServerName(id))).toEqual([]);
    const addresses = OFFICIAL_CONNECTORS.map(({ url }) => canonicalConnectorUrl(url));
    expect(addresses).not.toContain(null);
    expect(new Set(addresses).size).toBe(OFFICIAL_CONNECTORS.length);
    expect(new Set(OFFICIAL_CONNECTORS.map(({ id }) => id)).size).toBe(OFFICIAL_CONNECTORS.length);
  });

  it.each([
    [" HTTPS://MCP.Linear.App/mcp/ ", "https://mcp.linear.app/mcp"],
    ["https://mcp.stripe.com/?#", "https://mcp.stripe.com"],
    ["https://mcp.example/MCP?team=a", "https://mcp.example/MCP?team=a"],
    ["http://mcp.linear.app/mcp", null],
    ["https://user:key@mcp.linear.app/mcp", null],
    ["${LINEAR_URL}", null],
  ])("compares %s as %s", (url, expected) => {
    expect(canonicalConnectorUrl(url)).toBe(expected);
  });

  it("finds a connector by its id or its address under another name", () => {
    expect(findOfficialConnector("linear")?.name).toBe("Linear");
    expect(findOfficialConnector("code", "https://api.githubcopilot.com/mcp")?.id).toBe("github");
    expect(findOfficialConnector("code", "https://example.com/mcp")).toBeUndefined();
    expect(findOfficialConnector("code")).toBeUndefined();
    expect(findOfficialConnector("linear", "https://example.com/mcp")).toBeUndefined();
    expect(findOfficialConnector("linear", connector("notion").url)?.id).toBe("notion");
  });

  it("drafts a server that saves as is, or asks only for the client the vendor needs", () => {
    for (const preset of OFFICIAL_CONNECTORS) {
      const draft = officialConnectorToDraft(preset);
      expect(draft).toMatchObject({ name: preset.id, kind: "http", url: preset.url });
      if (preset.authMode === "oauth-client") {
        expect(draftProblem(draft, new Set())).toEqual({ field: "clientId", reason: "missing" });
        expect(draft.oauth.issuer).toBe(preset.oauthIssuer ?? "");
        expect(draft.oauth.tokenEndpoint).toBe(preset.oauthTokenEndpoint ?? "");
      } else {
        expect(draftProblem(draft, new Set())).toBeUndefined();
        expect(draftConfig(draft)).toEqual(officialConnectorToConfig(preset));
      }
    }
    expect(officialConnectorToDraft(connector("gmail")).oauth).toMatchObject({
      manual: true,
      issuer: "https://accounts.google.com",
      tokenEndpoint: "https://oauth2.googleapis.com/token",
    });
    expect(officialConnectorToDraft(connector("github")).oauth).toMatchObject({
      manual: true,
      issuer: "https://github.com/login/oauth",
      tokenEndpoint: "https://github.com/login/oauth/access_token",
    });
  });

  it.each([
    ["another HTTP server", http("https://evil.example/mcp")],
    ["a command server", stdio],
  ])("never takes %s saved under a connector's name for the connector", (_, unrelated) => {
    const linear = connector("linear");
    const signedIn: McpGatewayServer = { name: "linear", summary: "", signIn: "signed-in" };
    expect(resolveOfficialConnectorState(linear, { linear: unrelated }, [signedIn])).toEqual({
      status: "available",
      serverName: null,
      config: null,
      gatewayServer: null,
    });
    // Adding the connector then picks a name of its own.
    expect(nextConnectorServerName(linear, { linear: unrelated })).toBe("linear-2");
    const taken = { linear: unrelated, "linear-2": unrelated };
    expect(officialConnectorToDraft(linear, taken).name).toBe("linear-3");
    expect(nextConnectorServerName(linear, { linear: unrelated, tracker: http(linear.url) })).toBe(
      "tracker",
    );
    expect(nextConnectorServerName(linear, {})).toBe("linear");
  });

  it("adds a connector only while its name is free, where the environment supports that", () => {
    const server = http(connector("linear").url);
    expect(addConnectorPatch("linear", server, true)).toEqual({
      addMcpServer: { name: "linear", server },
    });
    expect(addConnectorPatch("linear", server, false)).toEqual({ mcpServers: { linear: server } });
  });

  it("reports where a connector stands from its saved server and Chapter's sign-in", () => {
    const linear = connector("linear");
    const gateway = (signIn: McpGatewayServer["signIn"], name = "linear"): McpGatewayServer => ({
      name,
      summary: linear.url,
      signIn,
    });
    const status = (config: McpServerConfig, servers: ReadonlyArray<McpGatewayServer>) =>
      resolveOfficialConnectorState(linear, { linear: config }, servers).status;

    expect(resolveOfficialConnectorState(linear, {}, [gateway("signed-in")])).toEqual({
      status: "available",
      serverName: null,
      config: null,
      gatewayServer: null,
    });
    const on = http(linear.url);
    expect(status(on, [])).toBe("configured");
    expect(status(on, [gateway("signed-in", "other")])).toBe("configured");
    expect(status(on, [gateway("signed-in")])).toBe("connected");
    expect(status(on, [gateway("signed-out")])).toBe("needs-sign-in");
    expect(status(on, [gateway("unreachable")])).toBe("unreachable");
    expect(status(on, [gateway("no-sign-in")])).toBe("configured");
    expect(status(http(linear.url, false), [gateway("signed-in")])).toBe("disabled");

    // A server with its own credential doesn't wait for Chapter's sign-in.
    const keyed: McpServerConfig = {
      enabled: true,
      transport: {
        type: "http",
        url: linear.url,
        headers: [{ name: " authorization ", value: "", sensitive: true, valueRedacted: true }],
      },
    };
    expect(status(keyed, [gateway("signed-out")])).toBe("configured");
    expect(status(keyed, [gateway("signed-in")])).toBe("connected");
    expect(status(keyed, [gateway("unreachable")])).toBe("unreachable");

    // Without the gateway a held sign-in goes unused, and a missing one can't be added.
    for (const signIn of ["signed-in", "signed-out"] as const) {
      const off: McpGatewayServer = { ...gateway(signIn), unavailable: "labs-off" };
      expect(status(on, [off])).toBe("configured");
      expect(status(http(linear.url, false), [{ ...off, unavailable: "turned-off" }])).toBe(
        "disabled",
      );
    }
  });

  it("prefers the connector's own name among saved servers at its address", () => {
    const linear = connector("linear");
    const tracker = http("https://MCP.linear.app/mcp/");
    const signedIn: McpGatewayServer = { name: "tracker", summary: "", signIn: "signed-in" };
    expect(resolveOfficialConnectorState(linear, { tracker }, [signedIn])).toEqual({
      status: "connected",
      serverName: "tracker",
      config: tracker,
      gatewayServer: signedIn,
    });
    const own = http(linear.url);
    expect(
      resolveOfficialConnectorState(linear, { tracker, linear: own }, [signedIn]),
    ).toMatchObject({ status: "configured", serverName: "linear" });
  });

  it("filters by name, id, address, category and translated description", () => {
    const ids = (query: string) =>
      filterOfficialConnectors(OFFICIAL_CONNECTORS, query, (message) =>
        message === connector("notion").description ? "Seiten durchsuchen" : "",
      ).map(({ id }) => id);
    expect(ids("  ")).toHaveLength(OFFICIAL_CONNECTORS.length);
    expect(ids(" LINEAR ")).toEqual(["linear"]);
    expect(ids("google-cal")).toEqual(["google-calendar"]);
    expect(ids("githubcopilot")).toEqual(["github"]);
    expect(ids("commerce")).toEqual(["stripe"]);
    expect(ids("seiten")).toEqual(["notion"]);
    expect(ids("nothing here")).toEqual([]);
  });

  it("summarizes a connector across several environments", () => {
    const linear = connector("linear");
    const env = (
      mcpServers: Readonly<Record<string, McpServerConfig>> | null,
      servers: ReadonlyArray<McpGatewayServer> = [],
      canManage?: boolean,
    ): OfficialConnectorEnvironment => ({
      settings: mcpServers === null ? null : { mcpServers },
      gateway: { data: { servers } },
      ...(canManage === undefined ? {} : { canManage }),
    });
    const added = (name: string, signIn: McpGatewayServer["signIn"], canManage?: boolean) =>
      env({ [name]: http(linear.url) }, [{ name, summary: linear.url, signIn }], canManage);

    expect(summarizeOfficialConnector(linear, [env(null)])).toEqual({
      status: "loading",
      serverName: null,
      serverNames: [],
      icon: undefined,
      count: 0,
      totalMatching: 0,
      canSignIn: false,
    });
    expect(summarizeOfficialConnector(linear, [env({}), env({ linear: stdio })])).toEqual({
      status: "available",
      serverName: null,
      serverNames: [],
      icon: undefined,
      count: 2,
      totalMatching: 2,
      canSignIn: false,
    });
    expect(
      summarizeOfficialConnector(linear, [
        env({ linear: http(linear.url) }, [
          {
            name: "linear",
            summary: linear.url,
            signIn: "signed-in",
            icon: "data:image/png;base64,a",
          },
        ]),
        added("linear", "signed-out"),
      ]),
    ).toEqual({
      status: "connected",
      serverName: "linear",
      serverNames: ["linear"],
      icon: "data:image/png;base64,a",
      count: 1,
      totalMatching: 1,
      canSignIn: false,
    });

    // Saved under two names, only the servers under the one it opens are counted for it.
    expect(
      summarizeOfficialConnector(linear, [
        added("linear", "signed-in"),
        added("tracker", "signed-in"),
      ]),
    ).toMatchObject({
      status: "connected",
      serverName: "linear",
      serverNames: ["linear", "tracker"],
      count: 1,
      totalMatching: 2,
    });

    // It offers a sign-in only where this connection may start one, and opens that server.
    expect(
      summarizeOfficialConnector(linear, [added("linear", "signed-out", false)]),
    ).toMatchObject({ status: "needs-sign-in", canSignIn: false });
    expect(
      summarizeOfficialConnector(linear, [
        added("linear", "signed-out", false),
        added("tracker", "signed-out", true),
      ]),
    ).toMatchObject({ serverName: "tracker", count: 1, totalMatching: 2, canSignIn: true });
  });
});
