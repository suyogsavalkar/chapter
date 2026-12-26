import { useGT } from "gt-react-native";
import { ScrollView } from "react-native";

import { Chip } from "../../components/ui/Chip";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";

/** iPhone's form of the thread list menu: its bar holds only search and +. */
export function ThreadListActions(props: {
  readonly onStartNewTask: () => void;
  /** Set while a filter saved by an earlier version still applies. */
  readonly onClearFilters?: (() => void) | undefined;
  readonly selectionActive: boolean;
  readonly onToggleSelectionMode?: (() => void) | undefined;
  /** List padding the scroller bleeds through so pills start where row content does. */
  readonly gutter: number;
}) {
  const gt = useGT();
  const { themeAppearance } = useAppearancePreferences();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -props.gutter, overflow: "visible" }}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 2, paddingBottom: 10, gap: 8 }}
    >
      {props.onClearFilters ? (
        <Chip
          label={gt`Show all threads`}
          icon="xmark.circle"
          selected
          glass
          colorScheme={themeAppearance}
          onPress={props.onClearFilters}
        />
      ) : null}
      <Chip
        label={gt`New thread`}
        icon="square.and.pencil"
        glass
        colorScheme={themeAppearance}
        onPress={props.onStartNewTask}
      />
      {props.onToggleSelectionMode ? (
        <Chip
          label={gt({ context: "verb, enters multi-select mode for threads" })`Select`}
          accessibilityLabel={props.selectionActive ? gt`Cancel selection` : gt`Select threads`}
          icon="checkmark.circle"
          selected={props.selectionActive}
          glass
          colorScheme={themeAppearance}
          onPress={props.onToggleSelectionMode}
        />
      ) : null}
    </ScrollView>
  );
}
