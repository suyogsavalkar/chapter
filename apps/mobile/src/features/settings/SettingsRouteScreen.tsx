import {
  visibleNavigationTabs,
  type NavigationTab,
} from "../layout/workspace/navigation-tab-order";
import {
  NAVIGATION_TAB_ICONS,
  WORKSPACE_TAB_LABELS,
  useNavigationTabOrder,
  useHiddenNavigationTabs,
} from "../layout/workspace/navigation-tabs";
import {
  DEVELOPER_DESTINATION_TITLES,
  useDeveloperDestinations,
} from "../layout/workspace/developer-destinations";
import { currentWorkspaceSelections } from "../layout/workspace/workspace-selection-store";
import { rememberedSettingsPage } from "../layout/workspace/workspace-tab-navigation";
import { useSelectWorkspaceTab } from "../layout/workspace/useSelectWorkspaceTab";
import {
  useWorkspaceTabControls,
  useWorkspaceTabsSelector,
} from "../layout/workspace/WorkspaceTabsContext";
import { ScreenScrollView as ScrollView } from "../../components/ui/ScreenScrollView";
import { EmptyState } from "../../components/ui/EmptyState";
import { useAuth, useUser } from "@clerk/expo";
import { useNavigationState } from "@react-navigation/native";
import { use, useRef, type ComponentRef } from "react";
import { Platform, View } from "react-native";
import { useNativeColumnLayoutMetrics } from "../../native/native-layout-metrics";
import { deriveProjectGroupLabel } from "@t3tools/client-runtime/state/project-grouping";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { hasCloudPublicConfig } from "../cloud/publicConfig";
import { useAdaptiveWorkspaceLayout } from "../layout/adaptive-workspace-context";
import { useSavedRemoteConnections } from "../../state/use-remote-environment-registry";
import {
  SettingsListSections,
  type SettingsListRow,
  type SettingsListSection,
} from "./components/SettingsListSections";
import { SettingsSidebarContext } from "./components/SettingsSection";
import { SettingsScreen } from "./components/SettingsScreen";
import type { SettingsPageTarget } from "./components/settings-page-targets";
import { useSettingsEnvironmentMenu } from "./components/SettingsEnvironmentFilterHeader";
import { useSettingsEnvironmentFilter } from "./settings-environment-filter";
import { SETTINGS_GROUPS, type SettingsGroupRowId } from "./settings-groups";
import { filterSettingsSections } from "./settings-search";
import { usePaneRole } from "../../components/ui/Pane";
import { msg, useGT, useMessages, type Msg } from "gt-react-native";
import { openAccount } from "../layout/account-presentation";

export function SettingsRouteScreen() {
  const list = useSettingsListPlacement();
  return <SettingsListScreen sidebar={list.sidebar} selected={list.selected} />;
}

/** The Settings list inside a workspace shell that draws its bar, title and search itself. */
export function WorkspaceSettingsList() {
  const list = useSettingsListPlacement();
  return (
    <SettingsSidebarContext value={list.sidebar ? { selected: list.selected } : null}>
      <View className="flex-1 bg-screen">
        <SettingsListContent selected={list.selected} />
      </View>
    </SettingsSidebarContext>
  );
}

function useSettingsListPlacement() {
  const sidebar = usePaneRole() === "sidebar";
  // The page open beside the list: the route right above the Settings tab's route. While
  // another tab is open this list stays mounted, hidden, and must keep showing the page Settings
  // reopens on; otherwise returning shows it unselected for a frame before the page arrives.
  const selected = useNavigationState((state) => {
    const list = state.routes.findIndex((route) => route.name === "Settings");
    if (list >= 0) return state.routes[list + 1]?.name ?? null;
    return sidebar ? rememberedSettingsPage(currentWorkspaceSelections()) : null;
  });
  return { sidebar, selected };
}

function SettingsListContent(props: { readonly selected: string | null }) {
  return hasCloudPublicConfig() ? (
    <ConfiguredSettingsRouteScreen {...props} />
  ) : (
    <SettingsList {...props} accountRow={null} />
  );
}

export function SettingsListScreen(props: {
  readonly sidebar: boolean;
  readonly selected: string | null;
}) {
  const gt = useGT();
  const workspace = useWorkspaceTabControls();
  const settingsQuery = useWorkspaceTabsSelector((state) => state.tabs.settings.query);
  const environmentMenu = useSettingsEnvironmentMenu();
  return (
    <SettingsSidebarContext value={props.sidebar ? { selected: props.selected } : null}>
      <View className="flex-1 bg-screen">
        <SettingsScreen
          title={gt`Settings`}
          workspaceRoot={props.sidebar}
          menus={[environmentMenu]}
          search={
            workspace
              ? {
                  value: settingsQuery ?? "",
                  onChangeText: (query) =>
                    workspace.dispatch({
                      type: "query",
                      tab: "settings",
                      query,
                    }),
                  placeholder: gt`Search settings`,
                }
              : undefined
          }
        >
          <SettingsListContent selected={props.selected} />
        </SettingsScreen>
      </View>
    </SettingsSidebarContext>
  );
}

function ConfiguredSettingsRouteScreen(props: { readonly selected: string | null }) {
  const gt = useGT();
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false });
  const { user } = useUser();
  const accountLabel = !isLoaded
    ? gt`Checking`
    : !isSignedIn
      ? gt`Sign in`
      : (user?.primaryEmailAddress?.emailAddress ?? gt`Signed in`);

  return (
    <SettingsList
      {...props}
      accountRow={{
        id: "account",
        icon: "person.crop.circle",
        label: gt`Chapter Account`,
        value: accountLabel,
        disabled: !isLoaded,
        onPress: openAccount,
      }}
    />
  );
}

/** `accountRow` is null when this build has no Chapter Connect, which notifications need too. */
function SettingsList(props: {
  readonly accountRow: SettingsListRow | null;
  readonly selected: string | null;
}) {
  const gt = useGT();
  const m = useMessages();
  // UIKit's scroll-edge material takes the scroll view's own color; like the chat list, match
  // the sidebar's surface so the bar doesn't darken over content at rest.
  // Grouped cards only lift off the screen surface; the drawer is as dark as they are.
  const isSidebar = use(SettingsSidebarContext) !== null;
  const listSurface = isSidebar ? "bg-drawer" : "bg-screen";
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const insets = useSafeAreaInsets();
  // UIKit insets the scroll view by its column's safe area, which this context can report as 0.
  const bottomSafeArea = useNativeColumnLayoutMetrics()?.safeArea.bottom ?? insets.bottom;
  const workspace = useWorkspaceTabControls();
  const query = useWorkspaceTabsSelector((state) => state.tabs.settings.query) ?? "";
  const sectionRows = useSectionRows();
  const groups = useSettingsGroups(props.accountRow);
  const sections = filterSettingsSections(
    [{ id: "sections", rows: sectionRows }, ...groups],
    query,
    m,
  );

  return (
    <View collapsable={false} className="flex-1">
      <ScrollView
        ref={scrollViewRef}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        className={`flex-1 ${listSurface}`}
        contentContainerClassName="gap-4 px-5 pt-4"
        contentContainerStyle={{
          // The workspace's clearance keeps the last row above its search field and keyboard.
          paddingBottom:
            Platform.OS === "ios"
              ? Math.max(Math.max(bottomSafeArea, 18) + 18, workspace?.bottomClearance ?? 0) -
                bottomSafeArea
              : Math.max(Math.max(insets.bottom, 18) + 18, workspace?.bottomClearance ?? 0),
        }}
      >
        <SettingsListSections
          sections={sections}
          searching={query.trim().length > 0}
          selected={props.selected}
          onRevealSelectedAdvanced={
            isSidebar
              ? (y) => {
                  scrollViewRef.current?.scrollTo({ y: Math.max(0, y - 80), animated: true });
                }
              : undefined
          }
        />
        {sections.length === 0 ? (
          <EmptyState
            variant="plain"
            title={gt`No results`}
            detail={gt`No settings match “${{ query: query.trim() }}”.`}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

function useSettingsGroups(accountRow: SettingsListRow | null): SettingsListSection[] {
  const gt = useGT();
  const m = useMessages();
  const { savedConnectionsById } = useSavedRemoteConnections();
  const selectTab = useSelectWorkspaceTab();
  const environmentCount = Object.keys(savedConnectionsById).length;
  const { selectedTargets, projectGroups, selectedProjectKey } = useSettingsEnvironmentFilter();
  const noServerTargets = selectedTargets.length === 0;
  const selectedProject = projectGroups.find((group) => group.key === selectedProjectKey);
  const scopedProjectMembers =
    selectedProject?.members
      .map((member) => member.project)
      .filter((project) =>
        selectedTargets.some((target) => target.environmentId === project.environmentId),
      ) ?? [];
  const projectLabel =
    selectedProject && scopedProjectMembers.length > 0
      ? deriveProjectGroupLabel({
          groupKey: selectedProject.key,
          representative: scopedProjectMembers[0]!,
          members: scopedProjectMembers,
        })
      : (selectedProject?.label ?? gt`Unavailable project`);
  const page = (
    target: SettingsPageTarget,
    icon: SettingsListRow["icon"],
    label: string,
    extra?: Pick<SettingsListRow, "disabled" | "terms" | "value" | "valuePosition">,
  ): SettingsListRow => ({ id: target, icon, label, target, ...extra });
  const serverPage = (target: SettingsPageTarget, icon: SettingsListRow["icon"], label: string) =>
    page(target, icon, label, { disabled: noServerTargets });
  const rows: Record<SettingsGroupRowId, SettingsListRow | null> = {
    account: accountRow,
    SettingsProviderAccounts: serverPage(
      "SettingsProviderAccounts",
      "person.crop.circle",
      gt`Providers`,
    ),
    usage: {
      id: "usage",
      icon: NAVIGATION_TAB_ICONS.usage,
      label: m(WORKSPACE_TAB_LABELS.usage),
      onPress: () => selectTab("usage"),
    },
    SettingsTools: serverPage("SettingsTools", "cable.connector", gt`Connectors`),
    SettingsEnvironments: page("SettingsEnvironments", "desktopcomputer", gt`Environments`, {
      value: `${environmentCount}`,
      valuePosition: "trailing",
    }),
    SettingsAccess: page("SettingsAccess", "person.2", gt`Sharing & access`, {
      disabled: environmentCount === 0,
    }),
    SettingsOrganization: page("SettingsOrganization", "gearshape", gt`General`),
    SettingsNotifications: accountRow
      ? page("SettingsNotifications", "bell.badge", gt`Notifications`)
      : null,
    SettingsAppearance: page("SettingsAppearance", "paintbrush", gt`Appearance`),
    SettingsThreadRows: page("SettingsThreadRows", "text.alignleft", gt`Thread rows`),
    SettingsFollowUp: page("SettingsFollowUp", "bubble.left.and.bubble.right", gt`Chat`),
    SettingsNavigation: page("SettingsNavigation", "line.3.horizontal", gt`Navigation tabs`),
    SettingsVoice: page("SettingsVoice", "mic", gt`Voice`),
    SettingsKeyboard: page("SettingsKeyboard", "keyboard", gt`Keyboard`),
    SettingsArchive: page("SettingsArchive", "archivebox", gt`Archive`),
    SettingsProjectOverview: page(
      "SettingsProjectOverview",
      "folder",
      gt`Projects`,
      selectedProjectKey !== null ? { value: projectLabel } : undefined,
    ),
    SettingsEnvironmentSourceControl: serverPage(
      "SettingsEnvironmentSourceControl",
      "arrow.triangle.branch",
      gt`Source control & issues`,
    ),
    SettingsWorktrees: serverPage("SettingsWorktrees", "square.on.square", gt`Worktrees`),
    SettingsDiffs: page("SettingsDiffs", "file.diff", gt`Diffs`),
    SettingsThreads: serverPage("SettingsThreads", "text.bubble", gt`Threads`),
    SettingsScheduledTasks: page("SettingsScheduledTasks", "clock", gt`Scheduled tasks`),
    SettingsEnvironmentMaintenance: page(
      "SettingsEnvironmentMaintenance",
      "arrow.clockwise",
      gt`Maintenance`,
      {
        disabled: noServerTargets,
        terms:
          selectedProjectKey === null &&
          selectedTargets.some(
            (target) => target.serverConfig.environment.capabilities.agentFeedback,
          )
            ? [msg({ context: "settings search keyword" })`agent feedback`]
            : [],
      },
    ),
    SettingsLabs: page("SettingsLabs", "flask", gt`Labs`),
    SettingsAbout: page("SettingsAbout", "info.circle", gt`About`),
  };
  return SETTINGS_GROUPS.map((group) => ({
    ...group,
    title: m(group.title),
    rows: group.rows.flatMap((id) => rows[id] ?? []),
  }));
}

/** Listed whether or not the tab bar shows them, so Settings always leads to each one. */
function useSectionRows(): SettingsListRow[] {
  const m = useMessages();
  const order = useNavigationTabOrder();
  const hidden = useHiddenNavigationTabs();
  const destinations = useDeveloperDestinations();
  const { layout } = useAdaptiveWorkspaceLayout();
  const capacity = Platform.OS === "android" && layout.usesSplitView ? 5 : 4;
  const selectTab = useSelectWorkspaceTab();
  const row = (tab: NavigationTab, label: string | Msg): SettingsListRow => ({
    id: tab,
    icon: NAVIGATION_TAB_ICONS[tab],
    label: m(label),
    onPress: () => selectTab(tab),
  });
  return [
    ...(visibleNavigationTabs(order, hidden, capacity).includes("threads")
      ? []
      : [row("threads", WORKSPACE_TAB_LABELS.threads)]),
    ...destinations.map((tab) => row(tab, DEVELOPER_DESTINATION_TITLES[tab])),
  ];
}
