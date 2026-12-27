import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import type { OrchestrationV2ThreadRole } from "@t3tools/contracts/orchestrationV2";

/** Beanie colors. Ember is the color of the knit in the artwork, so it needs no tint. */
export const BEANIE_TONES = {
  Ember: "#fe4526",
  Honey: "#ffae24",
  Pine: "#4b8d77",
  Ocean: "#3a83fa",
  Iris: "#9479aa",
  Rose: "#b66c78",
  Ink: "#41434b",
} as const;

const ROLE_COVERS = {
  "Chief of Staff": {
    gear: "readers",
    tone: BEANIE_TONES.Ocean,
    background: "cobalt",
    style: "poster",
    hat: true,
  },
  Engineer: {
    gear: "studio",
    tone: BEANIE_TONES.Pine,
    background: "spruce",
    style: "heavy",
    hat: true,
  },
  Product: {
    gear: "scout",
    tone: BEANIE_TONES.Iris,
    background: "plum",
    style: "poster",
    hat: true,
  },
  "VC Scout": {
    gear: "scout",
    tone: BEANIE_TONES.Ember,
    background: "cobalt",
    style: "poster",
    hat: true,
  },
  Analyst: {
    gear: "readers",
    tone: BEANIE_TONES.Ink,
    background: "spruce",
    style: "heavy",
    hat: true,
  },
  Editor: {
    gear: "studio",
    tone: BEANIE_TONES.Iris,
    background: "clay",
    style: "poster",
    hat: true,
  },
  Social: {
    gear: "shades",
    tone: BEANIE_TONES.Honey,
    background: "blossom",
    style: "repeat",
    hat: true,
  },
  Research: {
    gear: "readers",
    tone: BEANIE_TONES.Ocean,
    background: "lavender",
    style: "heavy",
    hat: true,
  },
  General: {
    gear: "plain",
    tone: BEANIE_TONES.Ember,
    background: "slate",
    style: "repeat",
    hat: true,
  },
} as const satisfies Record<string, AssistantCover>;

export type AssistantCoverRole = keyof typeof ROLE_COVERS;

/** Every suggested look, in the order pickers list them. */
export const ASSISTANT_COVER_ROLES = [
  "Chief of Staff",
  "Engineer",
  "Product",
  "Social",
  "Editor",
  "Research",
  "Analyst",
  "VC Scout",
  "General",
] as const satisfies ReadonlyArray<AssistantCoverRole>;

export const assistantCoverForRole = (role: AssistantCoverRole): AssistantCover =>
  ROLE_COVERS[role];

const ROLE_WORDS: ReadonlyArray<readonly [AssistantCoverRole, RegExp]> = [
  [
    "Engineer",
    /^(engineers?|engineering|dev|devs|devops|developers?|coders?|coding|frontend|backend|fullstack|infra|sre|architects?|software|tech)$/,
  ],
  ["Product", /^(products?|pm|roadmaps?|growth|design|designer|ux|strategy)$/],
  ["VC Scout", /^(vcs?|scout|scouting|venture|ventures|investors?|funds?|fundrais\w*)$/],
  [
    "Analyst",
    /^(analysts?|analysis|analytics|data|metrics|financ\w*|account\w*|bookkeep\w*|legal|deals?)$/,
  ],
  ["Editor", /^(edit|editor|editing|videos?|audio|podcasts?|footage|clips?|film)$/],
  [
    "Social",
    /^(social|socials|launch|instagram|tiktok|twitter|linkedin|youtube|marketing|community|posts?)$/,
  ],
  ["Research", /^(research|researcher|researching|papers?|literature|stud(y|ies)|science)$/],
];

/** These also describe rank within another job, so they count only when nothing names that job. */
const CHIEF_OF_STAFF_WORDS =
  /^(chief|staff|ops|operations|logistics|coordinator|ea|executive|manager|founder|inbox)$/;

/**
 * The role an assistant's name describes. The last word that names one wins, since that is the
 * job: a "Fund Analyst" is an analyst and "Market Research" is research. A "Product Manager" works
 * on the product.
 */
export function assistantCoverRole(name: string): AssistantCoverRole {
  let role: AssistantCoverRole = "General";
  for (const word of name.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    role =
      ROLE_WORDS.find(([, pattern]) => pattern.test(word))?.[0] ??
      (role === "General" && CHIEF_OF_STAFF_WORDS.test(word) ? "Chief of Staff" : role);
  }
  return role;
}

/** The role this text names, whatever its case, or null when Chapter has no such role. */
export function knownAssistantRole(text: string): AssistantCoverRole | null {
  const wanted = text.trim().toLowerCase();
  return ASSISTANT_COVER_ROLES.find((role) => role.toLowerCase() === wanted) ?? null;
}

/** The role picked for an assistant, or the one its name describes when none known was picked. */
export const resolveAssistantRole = (role: string | undefined, name: string): AssistantCoverRole =>
  knownAssistantRole(role ?? "") ?? assistantCoverRole(name);

/** The cover an assistant starts with. Its lettering follows the name, so none is stored. */
export function suggestAssistantCover(name: string): AssistantCover {
  return assistantCoverForRole(assistantCoverRole(name));
}

/** The `assistantCover` a thread is written with: the chosen one, or an assistant's first. */
export function assistantCoverFor(thread: {
  readonly threadRole?: OrchestrationV2ThreadRole | undefined;
  readonly title: string;
  readonly assistantCover?: AssistantCover | undefined;
}): { readonly assistantCover?: AssistantCover } {
  return thread.threadRole === "assistant"
    ? { assistantCover: thread.assistantCover ?? suggestAssistantCover(thread.title) }
    : {};
}
