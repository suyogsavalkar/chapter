import { COVER_ARTBOARD_SIZE, layoutCoverTitle } from "@t3tools/client-runtime/assistant-cover";
import { describe, expect, it } from "vite-plus/test";

import { COVER_LETTERING_FONT_SIZE, measureCoverLettering } from "./coverLettering";

// Widths CoreText measures for these titles in each font, in font sizes. Emoji are Android's, which
// are wider.
const DRAWN_WIDTHS = [
  { title: "リサーチ", poster: 4, heavy: 4 },
  { title: "ガイドブック", poster: 5.97, heavy: 5.97 },
  { title: "東京リサーチ", poster: 6, heavy: 6 },
  { title: "ＡＢＣ　ＶＣ", poster: 6, heavy: 6 },
  { title: "リサーチ VC", poster: 5.18, heavy: 5.86 },
  { title: "한국어 연구", poster: 4.56, heavy: 4.66 },
  { title: "🚀🚀🚀", poster: 3.75, heavy: 3.75 },
  { title: "ЩШЮЖМ", poster: 4.72, heavy: 4.72 },
  { title: "NGHIÊN CỨU THỊ TRƯỜNG", poster: 9.91, heavy: 14.67 },
  { title: "ÉCOLE", poster: 2.18, heavy: 3.72 },
  { title: "WEEKLY FUNDRAISING RESEARCH AND", poster: 13.42, heavy: 21.96 },
] as const;

describe("measureCoverLettering", () => {
  it.each(DRAWN_WIDTHS)("draws $title inside the cover", ({ title, poster, heavy }) => {
    for (const style of ["poster", "repeat", "heavy"] as const) {
      const { scaleX } = layoutCoverTitle(style, measureCoverLettering(style, title));
      const drawn = (style === "poster" ? poster : heavy) * COVER_LETTERING_FONT_SIZE * scaleX;
      expect(drawn).toBeLessThan(COVER_ARTBOARD_SIZE * 0.96);
      expect(drawn).toBeGreaterThan(COVER_ARTBOARD_SIZE * 0.6);
    }
  });

  it("measures an accented letter as wide as the plain one, and taller", () => {
    const plain = measureCoverLettering("poster", "ECOLE");
    const accented = measureCoverLettering("poster", "ÉCOLE");
    expect(accented.width).toBe(plain.width);
    expect(accented.height).toBeGreaterThan(plain.height);
  });
});
