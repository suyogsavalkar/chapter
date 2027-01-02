import { mSource } from "gt-react-native";
import { expect, it } from "vite-plus/test";

import {
  foldForSettingsPage,
  SETTINGS_GROUP_FOLDED,
  SETTINGS_GROUPS,
  settingsGroupExpanded,
} from "./settings-groups";
import { filterSettingsSections } from "./settings-search";

const SECTIONS: readonly {
  readonly id: string;
  readonly title: string;
  readonly collapsible?: true;
  readonly rows: readonly { readonly id: string; readonly label: string }[];
}[] = SETTINGS_GROUPS.map((group) => ({
  ...group,
  title: mSource(group.title),
  rows: group.rows.map((id) => ({ id, label: id })),
}));

it("puts every row in exactly one of the six groups", () => {
  expect(SECTIONS.map((group) => [group.title, group.collapsible === true])).toEqual([
    ["Account", false],
    ["AI connections", false],
    ["Apps & computers", false],
    ["Privacy & permissions", false],
    ["Preferences", false],
    ["Advanced", true],
  ]);
  expect(
    SECTIONS.find((group) => group.id === "ai-connections")?.rows.map((row) => row.id),
  ).toEqual(["SettingsProviderAccounts", "SettingsTools", "usage"]);
  expect(SECTIONS.flatMap((group) => group.rows.map((row) => row.id)).toSorted()).toEqual([
    "SettingsAbout",
    "SettingsAccess",
    "SettingsAppearance",
    "SettingsArchive",
    "SettingsDiffs",
    "SettingsEnvironmentMaintenance",
    "SettingsEnvironmentSourceControl",
    "SettingsEnvironments",
    "SettingsFollowUp",
    "SettingsKeyboard",
    "SettingsLabs",
    "SettingsNavigation",
    "SettingsNotifications",
    "SettingsOrganization",
    "SettingsProjectOverview",
    "SettingsProviderAccounts",
    "SettingsScheduledTasks",
    "SettingsThreadRows",
    "SettingsThreads",
    "SettingsTools",
    "SettingsVoice",
    "SettingsWorktrees",
    "account",
    "usage",
  ]);
});

it("folds Advanced until a search or one of its pages needs it", () => {
  const advanced = SECTIONS.at(-1)!;
  const expanded = (page: string | null, fold = SETTINGS_GROUP_FOLDED) =>
    settingsGroupExpanded(advanced, foldForSettingsPage(fold, page), false);

  expect(expanded(null)).toBe(false);
  expect(expanded("SettingsAppearance")).toBe(false);
  for (const row of advanced.rows) expect(expanded(row.id), row.id).toBe(true);
  // A page below an Advanced row that a link can open on its own.
  expect(expanded("SettingsDiagnostics")).toBe(true);

  // The user can fold it on an Advanced page, and the next Advanced page unfolds it again.
  const foldedOnPage = { open: false, page: "SettingsWorktrees" };
  expect(expanded("SettingsWorktrees", foldedOnPage)).toBe(false);
  expect(expanded("SettingsLabs", foldedOnPage)).toBe(true);

  const [match, ...others] = filterSettingsSections(SECTIONS, "submodules");
  expect(others).toEqual([]);
  expect(match?.rows.map((row) => row.id)).toEqual(["SettingsWorktrees"]);
  expect(settingsGroupExpanded(match!, SETTINGS_GROUP_FOLDED, true)).toBe(null);
});
