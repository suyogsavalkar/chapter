import type { AssistantCoverGear } from "@t3tools/contracts/assistantCover";

/** Runtime names of the bundled fonts. They match the PostScript names, which iOS looks up. */
export const COVER_FONTS = {
  "Anton-Regular": require("../../../assets/skip/Anton-Regular.ttf"),
  "ArchivoBlack-Regular": require("../../../assets/skip/ArchivoBlack-Regular.ttf"),
};

/** `knit` and `shade` recolor the beanie; scripts/generate-skip-knit.py makes them. */
export const SPRITES = {
  plain: {
    bare: require("../../../assets/skip/plain0.webp"),
    hat: require("../../../assets/skip/plain1.webp"),
    knit: require("../../../assets/skip/plain-knit.webp"),
    shade: require("../../../assets/skip/plain-shade.webp"),
  },
  scout: {
    bare: require("../../../assets/skip/scout0.webp"),
    hat: require("../../../assets/skip/scout1.webp"),
    knit: require("../../../assets/skip/scout-knit.webp"),
    shade: require("../../../assets/skip/scout-shade.webp"),
  },
  readers: {
    bare: require("../../../assets/skip/readers0.webp"),
    hat: require("../../../assets/skip/readers1.webp"),
    knit: require("../../../assets/skip/readers-knit.webp"),
    shade: require("../../../assets/skip/readers-shade.webp"),
  },
  studio: {
    bare: require("../../../assets/skip/studio0.webp"),
    hat: require("../../../assets/skip/studio1.webp"),
    knit: require("../../../assets/skip/studio-knit.webp"),
    shade: require("../../../assets/skip/studio-shade.webp"),
  },
  shades: {
    bare: require("../../../assets/skip/shades0.webp"),
    hat: require("../../../assets/skip/shades1.webp"),
    knit: require("../../../assets/skip/shades-knit.webp"),
    shade: require("../../../assets/skip/shades-shade.webp"),
  },
} satisfies Record<AssistantCoverGear, unknown>;

/** Pictures of the accessories, for their picker. */
export const GEAR_ICONS = {
  plain: null,
  scout: require("../../../assets/skip/scout.webp"),
  readers: require("../../../assets/skip/readers.webp"),
  studio: require("../../../assets/skip/studio.webp"),
  shades: require("../../../assets/skip/shades.webp"),
} satisfies Record<AssistantCoverGear, unknown>;
