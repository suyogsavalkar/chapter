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
};

// The bundled fonts cover Latin-1 and curly quotes. The system font draws the rest, and these widths are the most its
// letters take on iOS or Android: too wide an estimate narrows a title, too small a one cuts it off.
const SYSTEM_WIDTHS = { emoji: 125, fullWidth: 100, wideLetter: 100, letter: 80 };
const SYSTEM_ASCENT = 0.9;
const SYSTEM_MARKED_ASCENT = 1.02;
const SYSTEM_DESCENT = 0.15;

const EMOJI = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF]/u;
const FULL_WIDTH =
  /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7AF\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6\u{20000}-\u{3FFFF}]/u;
const WIDE_LETTER = /[ÆŒ…—→←∞ЖМФШЩЪЫЮЉЊΜΦΨΩ]/u;
// Joiners and accents that have no single-letter form take no room of their own.
const NO_WIDTH = /[\p{Mn}\u200B-\u200F\u2060]/u;

function systemWidth(character: string): number {
  if (EMOJI.test(character)) return SYSTEM_WIDTHS.emoji;
  if (FULL_WIDTH.test(character)) return SYSTEM_WIDTHS.fullWidth;
  return WIDE_LETTER.test(character) ? SYSTEM_WIDTHS.wideLetter : SYSTEM_WIDTHS.letter;
}

/**
 * The font for a cover style, the size `text` takes at `COVER_LETTERING_FONT_SIZE`, and how far of
 * that height is below the baseline.
 */
export function measureCoverLettering(style: AssistantCoverStyle, text: string) {
  const font = style === "poster" ? ANTON : ARCHIVO_BLACK;
  let width = 0;
  let ascent = font.capHeight;
  let descent = 0;
  const plainQuotes = text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
  for (const character of plainQuotes.normalize("NFC")) {
    if (NO_WIDTH.test(character)) continue;
    const [base = character, mark] = character.normalize("NFD");
    const bundled =
      character.codePointAt(0)! <= 0xff ? font.widths[base.codePointAt(0)! - 32] : undefined;
    if (bundled !== undefined) {
      width += bundled;
      if (mark !== undefined) ascent = Math.max(ascent, font.markedHeight);
      continue;
    }
    width += systemWidth(character);
    const marked = mark !== undefined && !FULL_WIDTH.test(character);
    ascent = Math.max(ascent, marked ? SYSTEM_MARKED_ASCENT : SYSTEM_ASCENT);
    descent = SYSTEM_DESCENT;
  }
  return {
    family: font.family,
    width: (width / 100) * COVER_LETTERING_FONT_SIZE,
    height: (ascent + descent) * COVER_LETTERING_FONT_SIZE,
    descent: descent * COVER_LETTERING_FONT_SIZE,
  };
}
