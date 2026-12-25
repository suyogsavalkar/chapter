import { describe, expect, it } from "vite-plus/test";
import {
  effectiveHiddenNavigationTabs,
  resolveSelectedNavigationTab,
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

  it("starts without the developer sections and keeps one that was opened anyway", () => {
    const hidden = effectiveHiddenNavigationTabs(undefined, "issues", undefined);
    expect(visibleNavigationTabs(undefined, hidden)).toEqual(["threads", "usage"]);
    expect(resolveSelectedNavigationTab(undefined, hidden, "issues")).toBe("issues");
    expect(resolveSelectedNavigationTab(undefined, hidden, "workflows")).toBe("workflows");
    expect(resolveSelectedNavigationTab(undefined, ["threads"], "threads")).toBe("pullRequests");
  });
});
