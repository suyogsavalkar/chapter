import { use, useRef, useState, type ComponentProps } from "react";
import { View } from "react-native";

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
  readonly onRevealSelectedAdvanced?: ((y: number) => void) | undefined;
}) {
  const [savedFold, setFold] = useState(SETTINGS_GROUP_FOLDED);
  const fold = foldForSettingsPage(savedFold, props.selected);
  if (fold !== savedFold) setFold(fold);
  const advancedSectionYRef = useRef<number | null>(null);
  const selectedRowYRef = useRef<{ readonly target: string; readonly y: number } | null>(null);
  const revealedSelectedRef = useRef<string | null>(null);

  const tryRevealSelected = () => {
    const selected = props.selected;
    if (
      selected === null ||
      props.searching ||
      !props.onRevealSelectedAdvanced ||
      revealedSelectedRef.current === selected
    ) {
      return;
    }
    const sectionY = advancedSectionYRef.current;
    const row = selectedRowYRef.current;
    if (sectionY === null || row === null || row.target !== selected) return;
    revealedSelectedRef.current = selected;
    props.onRevealSelectedAdvanced(sectionY + row.y);
  };

  return props.sections.map((section) => {
    const expanded = settingsGroupExpanded(section, fold, props.searching);
    const content = (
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
          : section.rows.map(({ id, ...row }) => {
              const shouldReveal =
                Boolean(section.collapsible) &&
                !props.searching &&
                Boolean(props.onRevealSelectedAdvanced) &&
                props.selected !== null &&
                row.target === props.selected;
              if (!shouldReveal) return <SettingsRow key={id} {...row} />;
              const target = row.target;
              return (
                <View
                  key={id}
                  onLayout={(event) => {
                    if (!target) return;
                    selectedRowYRef.current = { target, y: event.nativeEvent.layout.y };
                    tryRevealSelected();
                  }}
                >
                  <SettingsRow {...row} />
                </View>
              );
            })}
      </SettingsSection>
    );
    if (!section.collapsible) return content;
    return (
      <View
        key={section.id}
        onLayout={(event) => {
          advancedSectionYRef.current = event.nativeEvent.layout.y;
          tryRevealSelected();
        }}
      >
        {content}
      </View>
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
