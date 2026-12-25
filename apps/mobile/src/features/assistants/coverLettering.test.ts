import {
  assistantCoverLettering,
  COVER_ARTBOARD_SIZE,
  layoutCoverTitle,
} from "@t3tools/client-runtime/assistant-cover";
import { describe, expect, it } from "vite-plus/test";

import { measureCoverLettering } from "./coverLettering";

describe("measureCoverLettering", () => {
  it.each(["poster", "repeat", "heavy"] as const)("keeps %s titles on the cover", (style) => {
    for (const name of ["I", "Maya", "École", "リサーチ", "Weekly fundraising research and data"]) {
      const { width, height } = measureCoverLettering(style, assistantCoverLettering({}, name));
      const { centers, scaleX, scaleY } = layoutCoverTitle(style, { width, height });
      const half = (height * scaleY) / 2;
      expect(width * scaleX).toBeGreaterThan(0);
      expect(width * scaleX).toBeLessThan(COVER_ARTBOARD_SIZE);
      expect(centers[0]! - half).toBeGreaterThan(0);
      if (centers.length > 1) expect(half * 2).toBeLessThan(centers[1]! - centers[0]!);
    }
  });

  it("measures an accented letter as wide as the plain one, and taller", () => {
    const plain = measureCoverLettering("poster", "ECOLE");
    const accented = measureCoverLettering("poster", "ÉCOLE");
    expect(accented.width).toBe(plain.width);
    expect(accented.height).toBeGreaterThan(plain.height);
  });
});
