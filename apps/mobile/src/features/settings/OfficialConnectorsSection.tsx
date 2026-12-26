import {
  type EnvironmentWriteOutcome,
  writeToEnvironments,
} from "@t3tools/client-runtime/environment-matrix";
import {
  addConnectorPatch,
  filterOfficialConnectors,
  nextConnectorServerName,
  OFFICIAL_CONNECTORS,
  type OfficialConnector,
  type OfficialConnectorSummary,
  officialConnectorToConfig,
  officialConnectorToDraft,
  resolveOfficialConnectorState,
  summarizeOfficialConnector,
} from "@t3tools/client-runtime/official-connectors";
import type { ToolLock, ToolsEnvironment } from "@t3tools/client-runtime/tools-matrix";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ServerSettingsPatch } from "@t3tools/contracts/settings";
import { themeColorContrastRatio } from "@t3tools/shared/mobileTheme";
import { Image } from "expo-image";
import { useGT, useMessages } from "gt-react-native";
import { type ComponentProps, useState } from "react";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { ListInputRow } from "../../components/ui/ListInputRow";
import { appAtomRegistry } from "../../state/atom-registry";
import { serverEnvironment } from "../../state/server";
import { MatrixListRow } from "./components/EnvironmentMatrix";
import { SettingsSection } from "./components/SettingsSection";
import type { McpServerForm } from "./McpServerSheet";
import { runToolWrite, toolCommands } from "./tools";

/** The vendor-hosted servers Chapter can add by itself, each with its state on the environments. */
export function OfficialConnectorsSection(props: {
  /** The connected environments the Settings filter selects. */
  readonly online: ReadonlyArray<ToolsEnvironment>;
  /** The ones a connector is added to. */
  readonly addable: ReadonlyArray<ToolsEnvironment>;
  readonly addLock: ToolLock | null;
  readonly onOpen: (serverName: string) => void;
  readonly onForm: (form: McpServerForm) => void;
  /** After a connector that signs in was added everywhere it was meant to go. */
  readonly onAdded: (name: string, environmentIds: ReadonlyArray<EnvironmentId>) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { online, addable, addLock } = props;
  const [adding, setAdding] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const connectors = filterOfficialConnectors(OFFICIAL_CONNECTORS, query, m);

  const add = (connector: OfficialConnector) => {
    if (connector.authMode === "oauth-client") {
      props.onForm({
        mode: { kind: "add" },
        environmentIds: addable.map(({ environmentId }) => environmentId),
        preset: {
          name: connector.name,
          draft: officialConnectorToDraft(
            connector,
            Object.fromEntries(
              addable.flatMap(({ settings }) => Object.entries(settings?.mcpServers ?? {})),
            ),
          ),
          setupHint: connector.setupHint,
        },
      });
      return;
    }
    // The name sent to each environment; one whose reply was lost keeps it if the server is there.
    const sent = new Map<EnvironmentId, string>();
    void runToolWrite(
      addable,
      async (environments) => {
        setAdding((current) => new Set([...current, connector.id]));
        const outcome = await addToEnvironments(connector, environments, sent);
        setAdding((current) => new Set([...current].filter((id) => id !== connector.id)));
        return outcome;
      },
      () => {
        // Under different names there's no one server to open; its row still offers the sign-in.
        const [name, ...others] = new Set(sent.values());
        if (connector.authMode === "oauth-auto" && name !== undefined && others.length === 0) {
          props.onAdded(name, [...sent.keys()]);
        }
      },
    );
  };

  return (
    <SettingsSection
      title={gt`Official connectors`}
      separated
      {...(addLock === null ? {} : { footer: m(addLock) })}
    >
      <ListInputRow
        accessibilityLabel={gt`Search official connectors`}
        placeholder={gt`Search official connectors`}
        value={query}
        keyboard="verbatim"
        returnKeyType="done"
        onChangeText={setQuery}
        {...(query === ""
          ? {}
          : { remove: { label: gt`Clear search`, onPress: () => setQuery("") } })}
      />
      {connectors.length > 0 ? null : (
        <MatrixListRow dimmed title={gt`No official connectors match.`} />
      )}
      {connectors.map((connector) => {
        const summary = summarizeOfficialConnector(connector, online);
        const { serverName } = summary;
        return (
          <ConnectorRow
            key={connector.id}
            connector={connector}
            summary={summary}
            environmentCount={online.length}
            adding={adding.has(connector.id)}
            canAdd={addable.length > 0}
            onPress={() => (serverName === null ? add(connector) : props.onOpen(serverName))}
          />
        );
      })}
    </SettingsSection>
  );
}

/**
 * Adds a connector where it's still missing. Each run reads what the environments have now, since a
 * retry can follow much later: a server that is there is never replaced.
 */
async function addToEnvironments(
  connector: OfficialConnector,
  environments: ReadonlyArray<ToolsEnvironment>,
  sent: Map<EnvironmentId, string>,
): Promise<EnvironmentWriteOutcome<ToolsEnvironment>> {
  const present: ToolsEnvironment[] = [];
  const missing: Array<ToolsEnvironment & { readonly patch: ServerSettingsPatch }> = [];
  for (const environment of environments) {
    const { environmentId } = environment;
    const config = appAtomRegistry.get(serverEnvironment.configValueAtom(environmentId));
    const servers = (config?.settings ?? environment.settings)?.mcpServers ?? {};
    const name = nextConnectorServerName(connector, servers);
    if (resolveOfficialConnectorState(connector, servers, []).status !== "available") {
      if (sent.has(environmentId)) sent.set(environmentId, name);
      present.push(environment);
      continue;
    }
    sent.set(environmentId, name);
    missing.push({
      ...environment,
      patch: addConnectorPatch(
        name,
        officialConnectorToConfig(connector),
        config?.environment.capabilities.addMcpServerIfAbsent === true,
      ),
    });
  }
  const { saved, failed } = await writeToEnvironments(missing, ({ environmentId, patch }) =>
    toolCommands(environmentId).save(patch),
  );
  return { saved: [...present, ...saved], failed };
}

function ConnectorRow(props: {
  readonly connector: OfficialConnector;
  readonly summary: OfficialConnectorSummary;
  readonly environmentCount: number;
  readonly adding: boolean;
  readonly canAdd: boolean;
  readonly onPress: () => void;
}) {
  const m = useMessages();
  const { connector, summary } = props;
  const added = summary.serverName !== null;
  return (
    <MatrixListRow
      leading={
        <ConnectorIcon key={summary.icon ?? null} connector={connector} icon={summary.icon} />
      }
      title={connector.name}
      note={{ tone: "muted", text: m(connector.description) }}
      {...useConnectorStatus(props)}
      chevron={added}
      disabled={props.adding || (!added && (!props.canAdd || summary.status === "loading"))}
      onPress={props.onPress}
    />
  );
}

/** What the row's end says: the step it takes when tapped, or how the connector is doing. */
function useConnectorStatus({
  connector,
  summary,
  environmentCount,
  adding,
}: ComponentProps<typeof ConnectorRow>): { readonly action?: string; readonly value?: string } {
  const gt = useGT();
  if (adding) return { action: gt`Adding…` };
  switch (summary.status) {
    case "loading":
      return {};
    case "available":
      return {
        action:
          connector.authMode === "oauth-auto"
            ? gt({ context: "verb, adds a connector and signs in to it" })`Connect`
            : connector.authMode === "none"
              ? gt({ context: "verb, adds a connector" })`Add`
              : gt({ context: "verb, opens a connector's setup form" })`Set up`,
      };
    case "needs-sign-in":
      return summary.canSignIn
        ? { action: gt`Sign in` }
        : { value: gt({ context: "connector status" })`Needs sign-in` };
    case "connected":
      return {
        value:
          summary.count === environmentCount
            ? gt({ context: "connector status" })`Connected`
            : gt`Connected on ${{ count: summary.count }} of ${{ total: environmentCount }}`,
      };
    case "configured":
      return { value: gt({ context: "connector status" })`Added` };
    case "disabled":
      return { value: gt({ context: "connector status" })`Turned off` };
    case "unreachable":
      return { value: gt({ context: "connector status" })`Unreachable` };
  }
}

const ICON_SIZE = 24;

/** The server's own icon once an environment reports it; the brand's color and letters until then. */
function ConnectorIcon(props: {
  readonly connector: OfficialConnector;
  readonly icon: string | undefined;
}) {
  const { accentColor, monogram } = props.connector;
  const [failed, setFailed] = useState(false);
  if (props.icon !== undefined && !failed) {
    return (
      <Image
        source={{ uri: props.icon }}
        contentFit="contain"
        style={{ width: ICON_SIZE, height: ICON_SIZE, borderRadius: 5 }}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      // Near-black brand colors would disappear into a dark card without an edge.
      className="items-center justify-center rounded-full border border-border"
      style={{ width: ICON_SIZE, height: ICON_SIZE, backgroundColor: accentColor }}
    >
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        className="font-t3-bold"
        style={{
          color:
            themeColorContrastRatio(accentColor, "#FFFFFF") >=
            themeColorContrastRatio(accentColor, "#000000")
              ? "#FFFFFF"
              : "#000000",
          fontSize: 10,
          lineHeight: 14,
          includeFontPadding: false,
        }}
      >
        {monogram}
      </Text>
    </View>
  );
}
