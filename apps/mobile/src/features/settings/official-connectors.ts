import {
  type OfficialConnector,
  type OfficialConnectorStatus,
  resolveOfficialConnectorState,
} from "@t3tools/client-runtime/official-connectors";
import type { ToolsEnvironment } from "@t3tools/client-runtime/tools-matrix";

/** The first of these found on any environment speaks for the connector. */
const STATUS_ORDER: ReadonlyArray<OfficialConnectorStatus> = [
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
  readonly icon: string | undefined;
  /** How many environments are in `status`. */
  readonly count: number;
}

/** One state for a connector that each environment may have added, or not, by itself. */
export function summarizeOfficialConnector(
  connector: OfficialConnector,
  environments: ReadonlyArray<Pick<ToolsEnvironment, "settings" | "gateway">>,
): OfficialConnectorSummary {
  const states = environments.flatMap(({ settings, gateway }) =>
    settings === null
      ? []
      : [
          resolveOfficialConnectorState(
            connector,
            settings.mcpServers,
            gateway.data?.servers ?? [],
          ),
        ],
  );
  const status =
    STATUS_ORDER.find((candidate) => states.some((state) => state.status === candidate)) ??
    (states.length === 0 ? "loading" : "available");
  const matching = states.filter((state) => state.status === status);
  return {
    status,
    serverName: matching[0]?.serverName ?? null,
    icon: states.find((state) => state.gatewayServer?.icon !== undefined)?.gatewayServer?.icon,
    count: matching.length,
  };
}
