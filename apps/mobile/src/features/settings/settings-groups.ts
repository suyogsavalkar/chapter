import { msg, type Msg } from "gt-react-native";

import type { SettingsPageTarget } from "./components/settings-page-targets";
import type { SettingsPageName } from "./settings-navigation";

type SettingsGroup = {
  readonly id: string;
  readonly title: string | Msg;
  /** Starts folded, and opens when one of its pages does. */
  readonly collapsible?: true;
  readonly rows: readonly (SettingsPageTarget | "account" | "usage")[];
};

/** The Settings list, in the same groups and order as `settingsSearch.ts` on desktop. */
export const SETTINGS_GROUPS = [
  {
    id: "account",
    title: msg({ context: "settings section" })`Account`,
    rows: ["account"],
  },
  {
    id: "ai-connections",
    title: msg("AI connections"),
    rows: ["SettingsProviderAccounts", "SettingsTools", "usage"],
  },
  {
    id: "apps-and-computers",
    title: msg("Apps & computers"),
    rows: ["SettingsEnvironments"],
  },
  {
    id: "privacy-and-permissions",
    title: msg("Privacy & permissions"),
    rows: ["SettingsAccess"],
  },
  {
    id: "preferences",
    title: msg("Preferences"),
    rows: [
      "SettingsOrganization",
      "SettingsNotifications",
      "SettingsAppearance",
      "SettingsThreadRows",
      "SettingsFollowUp",
      "SettingsNavigation",
      "SettingsVoice",
      "SettingsKeyboard",
      "SettingsArchive",
    ],
  },
  {
    id: "advanced",
    title: msg({ context: "settings section" })`Advanced`,
    collapsible: true,
    rows: [
      "SettingsProjectOverview",
      "SettingsEnvironmentSourceControl",
      "SettingsWorktrees",
      "SettingsDiffs",
      "SettingsThreads",
      "SettingsScheduledTasks",
      "SettingsEnvironmentMaintenance",
      "SettingsLabs",
      "SettingsAbout",
    ],
  },
] as const satisfies readonly SettingsGroup[];

export type SettingsGroupRowId = (typeof SETTINGS_GROUPS)[number]["rows"][number];

const ADVANCED_PAGES: ReadonlySet<string> = new Set<SettingsPageName>([
  ...SETTINGS_GROUPS.flatMap((group) => ("collapsible" in group ? group.rows : [])),
  // Pages below an Advanced row that a link can open on their own.
  "SettingsEnvironmentNewThreads",
  "SettingsEnvironmentAgentBehavior",
  "SettingsScheduledTaskNew",
  "SettingsClientStorage",
  "SettingsDiagnostics",
  "SettingsOpenSourceLicenses",
  "SettingsOpenSourceLicense",
]);

export function isAdvancedSettingsPage(name: string | null): boolean {
  return name !== null && ADVANCED_PAGES.has(name);
}

/** Whether the folded group is open, and the page that was last checked for opening it. */
export interface SettingsGroupFold {
  readonly open: boolean;
  readonly page: string | null;
}

export const SETTINGS_GROUP_FOLDED: SettingsGroupFold = { open: false, page: null };

/** Opening an Advanced page unfolds the group. Staying on that page leaves the user free to fold it. */
export function foldForSettingsPage(
  fold: SettingsGroupFold,
  page: string | null,
): SettingsGroupFold {
  return fold.page === page ? fold : { page, open: fold.open || isAdvancedSettingsPage(page) };
}

/** Null when the group has nothing to fold: search lists every match under a plain heading. */
export function settingsGroupExpanded(
  group: { readonly collapsible?: true },
  fold: SettingsGroupFold,
  searching: boolean,
): boolean | null {
  return group.collapsible && !searching ? fold.open : null;
}
