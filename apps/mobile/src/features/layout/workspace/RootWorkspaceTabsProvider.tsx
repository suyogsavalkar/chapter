import type { NavigationState } from "@react-navigation/native";
import { createContext, use, type ReactNode } from "react";
import { Platform } from "react-native";
import { androidWorkspaceSettingsOpen } from "./android-workspace-tabs";
import { WorkspaceTabsProvider } from "./WorkspaceTabsContext";
import { workspaceTabOf } from "./workspace-tabs-state";

interface AndroidWorkspaceRoot {
  /**
   * The rail's `useNavigation()` dispatches to the focused navigator, which may be nested Settings.
   * Target the root stack's key (and read `rootNavigationRef`'s state) so a tab press resets the root.
   */
  readonly key: string;
  /** Settings is derived from navigation rather than kept in the tab reducer. */
  readonly settingsOpen: boolean;
  readonly settingsRoute: NavigationState["routes"][number] | undefined;
  readonly settingsPage: string | null;
}

const AndroidWorkspaceRootContext = createContext<AndroidWorkspaceRoot | null>(null);

export function useAndroidWorkspaceRoot() {
  return use(AndroidWorkspaceRootContext);
}

/**
 * The one tab controller, above the root navigator, so the command palette and the split sidebar
 * switch the same tabs as the workspace. iOS reads Settings from its navigator, which knows what
 * is presented over the workspace.
 */
export function RootWorkspaceTabsProvider(props: {
  readonly state: NavigationState;
  readonly children: ReactNode;
}) {
  const key = props.state.key;
  const settingsOpen = Platform.OS === "android" && androidWorkspaceSettingsOpen(props.state);
  const settingsIndex = props.state.routes.findIndex((route) => route.name === "Settings");
  const settingsRoute = settingsIndex < 0 ? undefined : props.state.routes[settingsIndex];
  const settingsPage =
    settingsIndex < 0 ? null : (props.state.routes[settingsIndex + 1]?.name ?? null);
  const root = { key, settingsOpen, settingsRoute, settingsPage };
  return (
    <WorkspaceTabsProvider
      // A cold-start link lands on a page with no list selection; Android starts on that page's list.
      initialTab={
        Platform.OS === "android"
          ? workspaceTabOf(props.state.routes.find((route) => route.name !== "Home")?.name)
          : undefined
      }
    >
      {Platform.OS === "android" ? (
        <AndroidWorkspaceRootContext value={root}>{props.children}</AndroidWorkspaceRootContext>
      ) : (
        props.children
      )}
    </WorkspaceTabsProvider>
  );
}
