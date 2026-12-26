import type { AppBarMenuItem } from "../../../components/ui/AppBar.types";

/** The header of the workspace thread list, on Home and in the sidebar column. */
export interface WorkspaceListHeaderProps {
  /** Spoken for the brand title, such as "Chapter, Threads". */
  readonly accessibilityLabel: string;
  /** The connection status beside the brand opens environment settings. */
  readonly onOpenEnvironments: () => void;
  readonly search: {
    readonly value: string;
    readonly onChangeText: (value: string) => void;
    readonly onActiveChange?: (active: boolean) => void;
    readonly placeholder: string;
    readonly accessibilityLabel: string;
  };
  readonly menu: {
    /** Whether a saved filter hides threads; the menu offers to clear it. */
    readonly filtered: boolean;
    readonly items: ReadonlyArray<AppBarMenuItem>;
  };
  /** iOS: a settings button. Android reaches Settings from the workspace navigation. */
  readonly onOpenSettings?: () => void;
  /**
   * Set when the list is the workspace's sidebar column, which draws its own bar on iOS. Without
   * it the iOS workspace root's toolbar draws the list's bar and search.
   */
  readonly sidebar?: {
    readonly width: number;
    readonly visible: boolean;
    readonly onRequestVisibility: () => void;
  };
}

export function workspaceListMenuIcon(filtered: boolean) {
  return filtered ? "line.3.horizontal.decrease.circle.fill" : "ellipsis.circle";
}
