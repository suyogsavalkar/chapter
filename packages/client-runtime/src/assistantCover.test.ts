import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import { describe, expect, it } from "vite-plus/test";

import {
  assistantCoverLettering,
  assistantCoverPalette,
  assistantCoverRole,
  resolveAssistantCover,
  shuffleAssistantCover,
  suggestAssistantCover,
  withAssistantCoverTitle,
} from "./assistantCover.ts";

describe("assistant covers", () => {
  it.each([
    ["VC Scout", "VC Scout"],
    ["Fund Analyst", "Analyst"],
    ["Market Research", "Research"],
    ["Instagram", "Social"],
    ["Video editor", "Editor"],
    ["Maya", "General"],
    ["Discovery", "General"],
    ["Chief of Staff", "Chief of Staff"],
    ["Operations", "Chief of Staff"],
    ["Staff Engineer", "Engineer"],
    ["Product Manager", "Product"],
    ["Community Manager", "Social"],
  ])("suggests a look for %s", (name, role) => {
    expect(assistantCoverRole(name)).toBe(role);
  });

  it("keeps a stored cover and suggests one for an older server's thread", () => {
    const assistantCover = suggestAssistantCover("Editor");
    expect(resolveAssistantCover({ title: "Scout", assistantCover })).toBe(assistantCover);
    expect(resolveAssistantCover({ title: "Scout" })).toEqual(suggestAssistantCover("Scout"));
  });

  it.each([0, 0.5, 0.999])(
    "shuffles to a different look, title and palette kept (%s)",
    (random) => {
      const current: AssistantCover = { ...suggestAssistantCover("Editor"), title: "Cuts" };
      const next = shuffleAssistantCover(current, () => random);
      expect(next.title).toBe("Cuts");
      expect(assistantCoverPalette(next.background)).toBe(
        assistantCoverPalette(current.background),
      );
      expect(next.gear).not.toBe(current.gear);
      expect(next.tone).not.toBe(current.tone);
      expect(next.background).not.toBe(current.background);
    },
  );

  it("letters a cover with its own title, or the name as it changes", () => {
    const look = suggestAssistantCover("Maya");
    const titled = withAssistantCoverTitle(look, " Deals ", "Maya");
    expect(titled.title).toBe("Deals");
    expect(assistantCoverLettering(titled, "Renamed")).toBe("DEALS");
    for (const text of ["", "Maya"]) {
      const following = withAssistantCoverTitle(titled, text, "Maya");
      expect(following).toEqual(look);
      expect(assistantCoverLettering(following, "Renamed")).toBe("RENAMED");
    }
    const long = "Weekly fundraising research and analysis";
    expect(withAssistantCoverTitle(look, long, "Maya").title).toBe(
      "Weekly fundraising research and",
    );
  });
});
