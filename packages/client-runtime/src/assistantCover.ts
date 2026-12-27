import {
  ASSISTANT_COVER_TITLE_MAX_LENGTH,
  AssistantCoverGear,
  AssistantCoverStyle,
  type AssistantCover,
  type AssistantCoverBackground,
} from "@t3tools/contracts/assistantCover";
import type { ExecutionEnvironmentCapabilities } from "@t3tools/contracts/environment";
import {
  type AssistantCoverRole,
  BEANIE_TONES,
  suggestAssistantCover,
} from "@t3tools/shared/assistantCover";
import { graphemeCutIndex } from "@t3tools/shared/String";
import { msg, type Msg } from "gt-i18n";

export {
  ASSISTANT_COVER_ROLES,
  assistantCoverRole,
  suggestAssistantCover,
} from "@t3tools/shared/assistantCover";
export { ASSISTANT_COVER_TITLE_MAX_LENGTH } from "@t3tools/contracts/assistantCover";

/** Whether a server stores covers. Offer the editor only where it does; others refuse the save. */
export const canEditAssistantCover = (
  capabilities: Pick<ExecutionEnvironmentCapabilities, "assistantCovers"> | null | undefined,
): boolean => capabilities?.assistantCovers === true;

type CoverLabel = string | Msg;

interface CoverPaint {
  readonly background: AssistantCoverBackground;
  readonly label: CoverLabel;
  readonly fill: string;
  /** The lettering. */
  readonly ink: string;
}

export const ASSISTANT_COVER_PALETTES = {
  bright: [
    { background: "cobalt", label: msg("Cobalt"), fill: "#2543ef", ink: "#fcfa78" },
    { background: "lime", label: msg("Lime"), fill: "#c4f578", ink: "#063d30" },
    { background: "vermilion", label: msg("Vermilion"), fill: "#ff4921", ink: "#fff5d9" },
    { background: "blossom", label: msg("Blossom"), fill: "#ff9dc7", ink: "#941349" },
    { background: "butter", label: msg("Butter"), fill: "#ffdb57", ink: "#9a2712" },
    { background: "lavender", label: msg("Lavender"), fill: "#c3b1ff", ink: "#292292" },
  ],
  professional: [
    { background: "slate", label: msg("Sapphire"), fill: "#31548c", ink: "#e1edff" },
    { background: "spruce", label: msg("Jade"), fill: "#177365", ink: "#dcf5e4" },
    {
      background: "plum",
      label: msg({ context: "a color, violet" })`Iris`,
      fill: "#65599d",
      ink: "#f2eaff",
    },
    { background: "clay", label: msg("Garnet"), fill: "#97445c", ink: "#ffe4e6" },
    { background: "umber", label: msg("Copper"), fill: "#a45432", ink: "#ffeed3" },
    {
      background: "marine",
      label: msg({ context: "a color, blue" })`Ocean`,
      fill: "#156484",
      ink: "#daf4ff",
    },
  ],
} as const satisfies Record<string, ReadonlyArray<CoverPaint>>;

export type AssistantCoverPalette = keyof typeof ASSISTANT_COVER_PALETTES;

export const ASSISTANT_COVER_PALETTE_LABELS: Record<AssistantCoverPalette, CoverLabel> = {
  bright: msg({ context: "vivid cover colors" })`Bright`,
  professional: msg({ context: "muted cover colors" })`Professional`,
};

export function assistantCoverPalette(background: AssistantCoverBackground): AssistantCoverPalette {
  return ASSISTANT_COVER_PALETTES.bright.some((paint) => paint.background === background)
    ? "bright"
    : "professional";
}

const PAINTS = new Map<AssistantCoverBackground, CoverPaint>(
  Object.values(ASSISTANT_COVER_PALETTES)
    .flat()
    .map((paint) => [paint.background, paint]),
);

export const assistantCoverPaint = (background: AssistantCoverBackground): CoverPaint =>
  PAINTS.get(background)!;

/** The knit's color in the artwork; a beanie in it is drawn as it is. */
export const UNTINTED_BEANIE_TONE = BEANIE_TONES.Ember;

export const BEANIE_TONE_OPTIONS: ReadonlyArray<{
  readonly tone: string;
  readonly label: CoverLabel;
}> = [
  { tone: BEANIE_TONES.Ember, label: msg({ context: "a color, orange red" })`Ember` },
  { tone: BEANIE_TONES.Honey, label: msg({ context: "a color, yellow" })`Honey` },
  { tone: BEANIE_TONES.Pine, label: msg({ context: "a color, green" })`Pine` },
  { tone: BEANIE_TONES.Ocean, label: msg({ context: "a color, blue" })`Ocean` },
  { tone: BEANIE_TONES.Iris, label: msg({ context: "a color, violet" })`Iris` },
  { tone: BEANIE_TONES.Rose, label: msg({ context: "a color, pink" })`Rose` },
  { tone: BEANIE_TONES.Ink, label: msg({ context: "a color, near black" })`Ink` },
];

export const ASSISTANT_COVER_GEAR_LABELS: Record<AssistantCoverGear, CoverLabel> = {
  plain: msg({ context: "no accessory" })`None`,
  scout: msg("Binoculars"),
  readers: msg({ context: "eyeglasses" })`Glasses`,
  studio: msg("Headphones"),
  shades: msg("Sunglasses"),
};

export const ASSISTANT_COVER_STYLE_LABELS: Record<AssistantCoverStyle, CoverLabel> = {
  poster: msg({ context: "cover lettering" })`Poster`,
  repeat: msg({ context: "cover lettering, the title several times" })`Repeat`,
  heavy: msg({ context: "cover lettering" })`Bold`,
};

/** The looks to pick from when an assistant is made. */
export const ASSISTANT_COVER_ROLE_LABELS: Record<AssistantCoverRole, CoverLabel> = {
  "Chief of Staff": msg({ context: "an assistant's job" })`Chief of Staff`,
  Engineer: msg({ context: "an assistant's job, writing software" })`Engineer`,
  Product: msg({ context: "an assistant's job, product management" })`Product`,
  "VC Scout": msg({ context: "an assistant's job" })`VC Scout`,
  Analyst: msg({ context: "an assistant's job" })`Analyst`,
  Editor: msg({ context: "an assistant's job, editing videos" })`Editor`,
  Social: msg({ context: "an assistant's job, social media" })`Social`,
  Research: msg({ context: "an assistant's job" })`Research`,
  General: msg({ context: "an assistant's job, no specialty" })`General`,
};

/** The button that brings back the cover an assistant's name suggests. */
export const ASSISTANT_COVER_RESET_LABELS: Record<AssistantCoverRole, CoverLabel> = {
  "Chief of Staff": msg("Chief of Staff default"),
  Engineer: msg("Engineer default"),
  Product: msg("Product default"),
  "VC Scout": msg("VC Scout default"),
  Analyst: msg("Analyst default"),
  Editor: msg("Editor default"),
  Social: msg("Social default"),
  Research: msg("Research default"),
  General: msg("General default"),
};

/** Reads a typed hex color, with or without its `#`. Null until it is complete. */
export function parseBeanieTone(text: string): string | null {
  const digits = /^#?([0-9a-f]{6})$/i.exec(text.trim())?.[1];
  return digits === undefined ? null : `#${digits.toLowerCase()}`;
}

/** An assistant's cover, or the one its name suggests when its server never stored one. */
export function resolveAssistantCover(thread: {
  readonly title: string;
  readonly assistantCover?: AssistantCover | undefined;
}): AssistantCover {
  return thread.assistantCover ?? suggestAssistantCover(thread.title);
}

function pickOther<T>(options: ReadonlyArray<T>, current: T, random: () => number): T {
  const others = options.filter((option) => option !== current);
  return others[Math.floor(random() * others.length)]!;
}

/** Another look from the same palette. The lettering's words stay. */
export function shuffleAssistantCover(
  current: AssistantCover,
  random: () => number = Math.random,
): AssistantCover {
  const palette = ASSISTANT_COVER_PALETTES[assistantCoverPalette(current.background)];
  return {
    ...current,
    hat: true,
    gear: pickOther(AssistantCoverGear.literals, current.gear, random),
    tone: pickOther(
      BEANIE_TONE_OPTIONS.map((option) => option.tone),
      current.tone,
      random,
    ),
    background: pickOther(
      palette.map((paint) => paint.background),
      current.background,
      random,
    ),
    style: pickOther(AssistantCoverStyle.literals, undefined, random)!,
  };
}

/** `text` cut to what a cover can show, between words where it can be. */
function fitCoverTitle(text: string): string {
  const title = text.trim();
  if (title.length <= ASSISTANT_COVER_TITLE_MAX_LENGTH) return title;
  const lastSpace = title.lastIndexOf(" ", ASSISTANT_COVER_TITLE_MAX_LENGTH);
  if (lastSpace > 0) return title.slice(0, lastSpace).trimEnd();
  const characters = [...title];
  let end = 0;
  for (let length = 0; ; end += 1) {
    length += characters[end]!.length;
    if (length > ASSISTANT_COVER_TITLE_MAX_LENGTH) break;
  }
  return characters.slice(0, graphemeCutIndex(characters, end)).join("");
}

/** `cover` with the title typed for it. An empty one, or the name itself, follows the name. */
export function withAssistantCoverTitle(
  { title: _title, ...look }: AssistantCover,
  text: string,
  name: string,
): AssistantCover {
  const title = fitCoverTitle(text);
  return title === "" || text.trim() === name.trim() ? look : { ...look, title };
}

/** The words on a cover: its own title or the assistant's name, short enough to read. */
export function assistantCoverLettering(
  cover: Pick<AssistantCover, "title">,
  name: string,
): string {
  return fitCoverTitle(cover.title ?? name).toUpperCase();
}

/** Covers are laid out on a square this wide and scaled to the size they show at. */
export const COVER_ARTBOARD_SIZE = 900;

const COVER_TITLE_LINES: Record<
  AssistantCoverStyle,
  {
    readonly centers: ReadonlyArray<number>;
    readonly width: number;
    readonly height: number;
    /** How far a short title may grow past its natural proportions to fill the line. */
    readonly stretch: number;
  }
> = {
  poster: { centers: [158], width: 826, height: 238, stretch: 1.34 },
  repeat: { centers: [116, 289, 462], width: 842, height: 155, stretch: 1.45 },
  heavy: { centers: [127], width: 824, height: 211, stretch: 1.65 },
};

/** Where each line of the title is centered, and how far to scale lettering of the given size. */
export function layoutCoverTitle(
  style: AssistantCoverStyle,
  lettering: { readonly width: number; readonly height: number },
): {
  readonly centers: ReadonlyArray<number>;
  readonly scaleX: number;
  readonly scaleY: number;
} {
  const line = COVER_TITLE_LINES[style];
  const fitX = line.width / lettering.width;
  const fitY = line.height / lettering.height;
  const scale = Math.min(fitX, fitY) * line.stretch;
  return {
    centers: line.centers,
    scaleX: Math.min(fitX, scale),
    scaleY: Math.min(fitY, scale),
  };
}

const COVER_SKIP = {
  poster: { x: 444, top: 232, width: 922, angle: -0.045 },
  repeat: { x: 452, top: 257, width: 1090, angle: 0.15 },
  heavy: { x: 410, top: 236, width: 1070, angle: 0.13 },
} as const satisfies Record<AssistantCoverStyle, unknown>;

/** Skip's square sprite on the artboard: its center, its width, and its turn in radians. */
export function placeCoverSkip(cover: Pick<AssistantCover, "style" | "hat">): {
  readonly centerX: number;
  readonly centerY: number;
  readonly width: number;
  readonly angle: number;
} {
  const { x, top, angle, width: base } = COVER_SKIP[cover.style];
  // A bare head is shorter, so he stands larger and lower.
  const width = cover.hat ? base : Math.max(base, 1120);
  // He turns about a point near his chin, which is off the sprite's center.
  const offset = width * (cover.hat ? 0.04 : -0.09);
  return {
    centerX: x - Math.sin(angle) * offset,
    centerY: top + width * 0.4 + Math.cos(angle) * offset,
    width,
    angle,
  };
}
