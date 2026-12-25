import type { AssistantCoverStyle } from "@t3tools/contracts/assistantCover";

import type { COVER_FONTS } from "./coverAssets";

export const COVER_LETTERING_FONT_SIZE = 200;

interface FontMetrics {
  readonly family: keyof typeof COVER_FONTS;
  readonly capHeight: number;
  /** Capital height with a mark on top, as in É. */
  readonly markedHeight: number;
  /** Widths of the characters from space to Z, in hundredths of the font size. */
  readonly widths: ReadonlyArray<number>;
  /** The usual width of a letter this table leaves out. */
  readonly otherWidth: number;
}

// Read from the fonts' own tables. React Native cannot measure a string before it draws it.
const ANTON: FontMetrics = {
  family: "Anton-Regular",
  capHeight: 0.86,
  markedHeight: 1.1,
  widths: [
    23, 23, 43, 55, 46, 106, 52, 21, 29, 29, 45, 36, 24, 31, 23, 41, 49, 33, 49, 49, 49, 49, 49, 49,
    49, 49, 24, 25, 32, 31, 32, 49, 86, 49, 48, 47, 49, 41, 40, 48, 50, 23, 47, 47, 40, 75, 50, 49,
    47, 49, 48, 46, 40, 47, 47, 71, 48, 45, 41,
  ],
  otherWidth: 60,
};
const ARCHIVO_BLACK: FontMetrics = {
  family: "ArchivoBlack-Regular",
  capHeight: 0.69,
  markedHeight: 0.89,
  widths: [
    33, 33, 50, 66, 67, 100, 89, 28, 39, 39, 56, 66, 33, 33, 33, 28, 67, 67, 67, 67, 67, 67, 67, 67,
    67, 67, 33, 33, 66, 66, 66, 61, 74, 78, 78, 78, 78, 72, 67, 83, 83, 39, 67, 83, 67, 94, 83, 83,
    72, 83, 78, 72, 72, 83, 78, 100, 78, 78, 72,
  ],
  otherWidth: 80,
};

/** The font for a cover style and the size `text` takes at `COVER_LETTERING_FONT_SIZE`. */
export function measureCoverLettering(style: AssistantCoverStyle, text: string) {
  const font = style === "poster" ? ANTON : ARCHIVO_BLACK;
  const letters = text.normalize("NFD");
  const base = letters.replace(/\p{M}/gu, "");
  let width = 0;
  for (const character of base) {
    width += font.widths[character.codePointAt(0)! - 32] ?? font.otherWidth;
  }
  return {
    family: font.family,
    width: (width / 100) * COVER_LETTERING_FONT_SIZE,
    height: (base === letters ? font.capHeight : font.markedHeight) * COVER_LETTERING_FONT_SIZE,
  };
}
