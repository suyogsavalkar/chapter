import { use, useState, type ComponentProps } from "react";

import { SymbolView } from "../../../components/ui/AppSymbol";
import { ListRowLayout } from "../../../components/ui/ListRowLayout";
import { RowPressable } from "../../../components/ui/RowPressable";
import {
  foldForSettingsPage,
  SETTINGS_GROUP_FOLDED,
  settingsGroupExpanded,
} from "../settings-groups";
import type { SettingsSearchRow } from "../settings-search";
import { SettingsRow } from "./SettingsRow";
import { SettingsSection, SettingsSidebarContext } from "./SettingsSection";

export type SettingsListRow = ComponentProps<typeof SettingsRow> & SettingsSearchRow;

export interface SettingsListSection {
  readonly id: string;
  readonly title?: string;
  readonly collapsible?: true;
  readonly rows: readonly SettingsListRow[];
}

/** The Settings list's groups. `selected` is the page open beside or above the list. */
export function SettingsListSections(props: {
  readonly sections: readonly SettingsListSection[];
  readonly searching: boolean;
  readonly selected: string | null;
}) {
  const [savedFold, setFold] = useState(SETTINGS_GROUP_FOLDED);
  const fold = foldForSettingsPage(savedFold, props.selected);
  if (fold !== savedFold) setFold(fold);

  return props.sections.map((section) => {
    const expanded = settingsGroupExpanded(section, fold, props.searching);
    return (
      <SettingsSection key={section.id} title={expanded === null ? section.title : undefined}>
        {expanded === null ? null : (
          <SettingsDisclosureRow
            label={section.title ?? ""}
            expanded={expanded}
            onPress={() => setFold({ ...fold, open: !expanded })}
          />
        )}
        {expanded === false
          ? null
          : section.rows.map(({ id, ...row }) => <SettingsRow key={id} {...row} />)}
      </SettingsSection>
    );
  });
}

function SettingsDisclosureRow(props: {
  readonly label: string;
  readonly expanded: boolean;
  readonly onPress: () => void;
}) {
  const sidebar = use(SettingsSidebarContext) !== null;
  return (
    <RowPressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ expanded: props.expanded }}
      onPress={props.onPress}
      className={sidebar ? "rounded-2xl" : "bg-grouped-card"}
    >
      <ListRowLayout
        icon="slider.horizontal.3"
        label={props.label}
        accessory={
          <SymbolView
            name={props.expanded ? "chevron.up" : "chevron.down"}
            size={16}
            tintColorClassName="accent-chevron"
            type="monochrome"
            weight="semibold"
          />
        }
      />
    </RowPressable>
  );
}
