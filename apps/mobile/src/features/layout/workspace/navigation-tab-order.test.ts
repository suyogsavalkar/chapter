import { describe, expect, it } from "vite-plus/test";
import {
  effectiveHiddenNavigationTabs,
  resolveSelectedNavigationTab,
  sectionsOutsideTabBar,
  selectedNavigationTab,
  highlightedNavigationTab,
  visibleNavigationTabs,
} from "./navigation-tab-order";

describe("navigation tab order", () => {
  it("keeps the other shared entry available when its remembered holder is hidden", () => {
    const hidden = effectiveHiddenNavigationTabs(
      ["usage", "pullRequests"],
      "threads",
      "pullRequests",
    );
    expect(visibleNavigationTabs(undefined, hidden)).toEqual(["threads", "issues"]);
    const activeHidden = effectiveHiddenNavigationTabs(["issues"], "issues", "issues");
    expect(visibleNavigationTabs(undefined, activeHidden)).toEqual([
      "threads",
      "pullRequests",
      "usage",
    ]);
    expect(
      visibleNavigationTabs(
        undefined,
        effectiveHiddenNavigationTabs(["issues", "pullRequests"], "threads", "issues"),
      ),
    ).toEqual(["threads", "usage"]);
    expect(
      visibleNavigationTabs(undefined, effectiveHiddenNavigationTabs([], "threads", "issues")),
    ).toEqual(["threads", "issues", "usage"]);
  });

  it("starts with only the threads, lists the rest in Settings and keeps one opened anyway", () => {
    const hidden = effectiveHiddenNavigationTabs(undefined, "issues", undefined);
    expect(visibleNavigationTabs(undefined, hidden)).toEqual(["threads"]);
    expect(sectionsOutsideTabBar(undefined, hidden)).toEqual([
      "pullRequests",
      "issues",
      "usage",
      "workflows",
    ]);
    expect(resolveSelectedNavigationTab(undefined, hidden, "issues")).toBe("issues");
    expect(resolveSelectedNavigationTab(undefined, hidden, "workflows")).toBe("workflows");
    expect(resolveSelectedNavigationTab(undefined, ["threads"], "threads")).toBe("pullRequests");
  });

  it("highlights the thread list, not Settings, for a section without a tab of its own", () => {
    for (const section of ["issues", "pullRequests", "workflows"] as const) {
      const hidden = effectiveHiddenNavigationTabs(undefined, section, undefined);
      expect(selectedNavigationTab(undefined, section, false, hidden), section).toBe("threads");
      expect(selectedNavigationTab(undefined, section, true, hidden), section).toBe("settings");
    }
    const shown = effectiveHiddenNavigationTabs([], "issues", undefined);
    expect(selectedNavigationTab(undefined, "issues", false, shown)).toBe("issues");
  });

  it("highlights Settings for an enabled section the tab bar has no room for", () => {
    const enabled = ["threads", "pullRequests", "usage"] as const;
    expect(highlightedNavigationTab(enabled, "usage", false, 2)).toBe("settings");
    expect(highlightedNavigationTab(enabled, "issues", false, 2)).toBe("threads");
    expect(highlightedNavigationTab(["usage"], "issues", false)).toBe("settings");
  });
});
