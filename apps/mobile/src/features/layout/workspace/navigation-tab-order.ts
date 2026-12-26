import { msg, type Msg } from "gt-react-native";

export const NAVIGATION_TAB_ORDER = ["threads", "pullRequests", "issues", "usage"] as const;
/** Built, but left out of the tab bar while workflows are a soft launch on web. */
type UnlistedTab = "workflows";
export type NavigationTab = (typeof NAVIGATION_TAB_ORDER)[number] | UnlistedTab;
/** Every section a workspace can show, listed in the tab bar or not. */
export const WORKSPACE_SECTIONS: readonly NavigationTab[] = [...NAVIGATION_TAB_ORDER, "workflows"];

const SHARED_SLOT_TABS = ["pullRequests", "issues"] as const;
export type SharedSlotTab = (typeof SHARED_SLOT_TABS)[number];

export function isSharedSlotTab(value: unknown): value is SharedSlotTab {
  return SHARED_SLOT_TABS.some((tab) => tab === value);
}

/**
 * Pull requests and issues share one slot in the tab bar. The open one holds it, or else the one
 * opened last; this returns the other, which the bar leaves out.
 */
export function sharedSlotAbsentee(
  selected: NavigationTab,
  last: unknown,
  hidden: readonly unknown[] = [],
): SharedSlotTab {
  let holder = isSharedSlotTab(selected) ? selected : last === "issues" ? last : "pullRequests";
  if (hidden.includes(holder)) holder = holder === "issues" ? "pullRequests" : "issues";
  return holder === "issues" ? "pullRequests" : "issues";
}

export function effectiveHiddenNavigationTabs(
  saved: readonly unknown[] | undefined,
  selected: NavigationTab,
  last: unknown,
) {
  const hidden = resolveHiddenNavigationTabs(saved);
  return [...hidden, sharedSlotAbsentee(selected, last, hidden)];
}

export function navigationCustomizationAvailable(
  registeredSections: number = NAVIGATION_TAB_ORDER.length - 1,
) {
  return registeredSections > 4;
}

export const NAVIGATION_TAB_LABELS: Readonly<Record<NavigationTab, string | Msg>> = {
  threads: msg({ context: "navigation tab, list of chat threads" })`Threads`,
  pullRequests: msg({ context: "navigation tab, pull requests" })`Pulls`,
  issues: msg({ context: "navigation tab, issues from an issue tracker" })`Issues`,
  workflows: msg({ context: "navigation tab, durable workflow runs" })`Workflows`,
  usage: msg({ context: "navigation tab, provider usage limits" })`Usage`,
};

function isNavigationTab(value: unknown): value is NavigationTab {
  return NAVIGATION_TAB_ORDER.some((tab) => tab === value);
}

/** Complete older preferences without losing their order or retaining removed sections. */
export function resolveNavigationTabOrder(saved?: readonly unknown[]): readonly NavigationTab[] {
  if (!saved?.length) return NAVIGATION_TAB_ORDER;
  return [...new Set([...saved.filter(isNavigationTab), ...NAVIGATION_TAB_ORDER])];
}

export function moveNavigationTab(
  saved: readonly unknown[] | undefined,
  tab: NavigationTab,
  position: number,
): readonly NavigationTab[] {
  const order = [...resolveNavigationTabOrder(saved)];
  const from = order.indexOf(tab);
  const to = Math.max(0, Math.min(order.length - 1, position));
  order.splice(from, 1);
  order.splice(to, 0, tab);
  return order;
}

/** These start in Settings instead of the tab bar; a saved choice, even an empty one, wins. */
const DEFAULT_HIDDEN_TABS: readonly NavigationTab[] = [...SHARED_SLOT_TABS, "usage"];

/** Saved with a choice of hidden tabs, so a later change of the defaults can tell the two apart. */
export const NAVIGATION_TAB_DEFAULTS_VERSION = 2;

/**
 * Version 1 stored its defaults as if the user had picked them, which would keep Usage in the tab
 * bar. Any other saved set differs from those defaults, so it is the user's own.
 */
export function isLegacyDefaultHiddenTabs(saved: readonly unknown[], version: unknown) {
  return (
    version === undefined &&
    saved.length === SHARED_SLOT_TABS.length &&
    SHARED_SLOT_TABS.every((tab) => saved.includes(tab))
  );
}

export function resolveHiddenNavigationTabs(
  saved: readonly unknown[] = DEFAULT_HIDDEN_TABS,
): readonly NavigationTab[] {
  return [...new Set(saved.filter(isNavigationTab))];
}

export function toggleNavigationTabVisibility(
  saved: readonly unknown[] | undefined,
  tab: NavigationTab,
) {
  const hidden = resolveHiddenNavigationTabs(saved);
  return hidden.includes(tab) ? hidden.filter((candidate) => candidate !== tab) : [...hidden, tab];
}

export function enabledNavigationTabs(saved?: readonly unknown[], hidden: readonly unknown[] = []) {
  const excluded = resolveHiddenNavigationTabs(hidden);
  return resolveNavigationTabOrder(saved).filter((tab) => !excluded.includes(tab));
}

export function visibleNavigationTabs(
  saved?: readonly unknown[],
  hidden?: readonly unknown[],
  capacity = 4,
) {
  return enabledNavigationTabs(saved, hidden).slice(0, capacity);
}

/**
 * The highlighted tab. Settings stands for the enabled sections the tab bar has no room for. A
 * hidden section mostly opens from a link in a thread, so the thread list stays lit for it.
 */
export function highlightedNavigationTab(
  enabled: readonly NavigationTab[],
  selected: NavigationTab,
  settingsOpen: boolean,
  capacity = 4,
): NavigationTab | "settings" {
  const position = enabled.indexOf(selected);
  if (settingsOpen || position >= capacity) return "settings";
  if (position >= 0) return selected;
  return enabled.slice(0, capacity).includes("threads") ? "threads" : "settings";
}

export function selectedNavigationTab(
  saved: readonly unknown[] | undefined,
  selected: NavigationTab,
  settingsOpen: boolean,
  hidden?: readonly unknown[],
  capacity?: number,
): NavigationTab | "settings" {
  return highlightedNavigationTab(
    enabledNavigationTabs(saved, hidden),
    selected,
    settingsOpen,
    capacity,
  );
}

/**
 * The tab a workspace starts on moves off a hidden section. Any other was opened on purpose, from
 * Settings, a command or a link, so it stays even without a place in the tab bar.
 */
export function resolveSelectedNavigationTab(
  saved: readonly unknown[] | undefined,
  hidden: readonly unknown[] | undefined,
  selected: NavigationTab,
) {
  const enabled = enabledNavigationTabs(saved, hidden);
  return selected !== "threads" || enabled.includes(selected) ? selected : enabled[0];
}
