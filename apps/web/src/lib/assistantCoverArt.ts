import {
  assistantCoverLettering,
  assistantCoverPaint,
  COVER_ARTBOARD_SIZE,
  layoutCoverTitle,
  placeCoverSkip,
  UNTINTED_BEANIE_TONE,
} from "@t3tools/client-runtime/assistant-cover";
import type { AssistantCover } from "@t3tools/contracts/assistantCover";

import antonUrl from "../assets/skip/anton-latin-400-normal.woff2";
import archivoBlackUrl from "../assets/skip/archivo-black-latin-400-normal.woff2";
import plain0Url from "../assets/skip/plain0.webp";
import plain1Url from "../assets/skip/plain1.webp";
import readers0Url from "../assets/skip/readers0.webp";
import readers1Url from "../assets/skip/readers1.webp";
import scout0Url from "../assets/skip/scout0.webp";
import scout1Url from "../assets/skip/scout1.webp";
import shades0Url from "../assets/skip/shades0.webp";
import shades1Url from "../assets/skip/shades1.webp";
import studio0Url from "../assets/skip/studio0.webp";
import studio1Url from "../assets/skip/studio1.webp";

const SPRITE_URLS = {
  plain: { bare: plain0Url, hat: plain1Url },
  readers: { bare: readers0Url, hat: readers1Url },
  scout: { bare: scout0Url, hat: scout1Url },
  shades: { bare: shades0Url, hat: shades1Url },
  studio: { bare: studio0Url, hat: studio1Url },
} as const satisfies Record<AssistantCover["gear"], unknown>;

// The sprites are 432px, so a larger image would only blur. A few sizes serve every surface.
const IMAGE_SIZES = [96, 192, 432] as const;
const MAX_UNUSED_COVERS = 48;

interface CoverArtRequest {
  readonly lettering: string;
  readonly pixels: number;
  readonly cover: Pick<AssistantCover, "gear" | "hat" | "tone" | "background" | "style">;
}

/** Names one drawn image, so equal covers at about the same size share it. */
export function assistantCoverArtKey(input: {
  readonly cover: AssistantCover;
  readonly name: string;
  readonly size: number;
  readonly pixelRatio: number;
}): string {
  const { gear, hat, tone, background, style } = input.cover;
  const pixels = input.size * input.pixelRatio;
  return JSON.stringify({
    lettering: assistantCoverLettering(input.cover, input.name),
    pixels: IMAGE_SIZES.find((size) => size >= pixels) ?? IMAGE_SIZES[2],
    cover: { gear, hat, tone: hat ? tone : UNTINTED_BEANIE_TONE, background, style },
  } satisfies CoverArtRequest);
}

const sprites = new Map<string, Promise<HTMLImageElement>>();

function loadSprite({ gear, hat }: CoverArtRequest["cover"]): Promise<HTMLImageElement> {
  const url = SPRITE_URLS[gear][hat ? "hat" : "bare"];
  const cached = sprites.get(url);
  if (cached) return cached;
  const image = new Image();
  image.src = url;
  const loading = image.decode().then(() => image);
  sprites.set(url, loading);
  loading.catch(() => sprites.delete(url));
  return loading;
}

let fonts: Promise<unknown> | undefined;

const loadFonts = () =>
  // A title still shows in the system font when one of these cannot load.
  (fonts ??= Promise.allSettled(
    [
      ["Skip Poster", antonUrl],
      ["Skip Heavy", archivoBlackUrl],
    ].map(async ([family, url]) => {
      const face = await new FontFace(family!, `url(${JSON.stringify(url)})`).load();
      document.fonts.add(face);
    }),
  ));

/**
 * Recolors only the red knit and keeps its own light, so ribbing and highlights survive. Mobile
 * stacks layers made by the same formula in generate-skip-knit.py.
 */
function tintBeanie(sprite: HTMLImageElement, tone: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = sprite.naturalWidth;
  canvas.height = sprite.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(sprite, 0, 0);
  const beanie = context.getImageData(0, 0, canvas.width, Math.ceil(canvas.height * 0.4125));
  const pixels = beanie.data;
  const rgb = [1, 3, 5].map((start) => Number.parseInt(tone.slice(start, start + 2), 16));
  for (let index = 0; index < pixels.length; index += 4) {
    const red = pixels[index]!;
    const green = pixels[index + 1]!;
    const blue = pixels[index + 2]!;
    if (red - green < 22 || red - blue < 30) continue;
    const strength = Math.min(1, (red - green - 22) / 48);
    const light = (red + green * 0.85) / 313;
    const white = Math.max(0, blue - 38 * light);
    for (let channel = 0; channel < 3; channel += 1) {
      pixels[index + channel] =
        pixels[index + channel]! * (1 - strength) + (rgb[channel]! * light + white) * strength;
    }
  }
  context.putImageData(beanie, 0, 0);
  return canvas;
}

function drawTitle(
  context: CanvasRenderingContext2D,
  text: string,
  style: AssistantCover["style"],
): void {
  if (text === "") return;
  context.font = `200px "${style === "poster" ? "Skip Poster" : "Skip Heavy"}", sans-serif`;
  const measured = context.measureText(text);
  const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = measured;
  const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = measured;
  const { centers, scaleX, scaleY } = layoutCoverTitle(style, {
    width: left + right || measured.width || 1,
    height: ascent + descent || 150,
  });
  for (const center of centers) {
    context.save();
    context.translate(COVER_ARTBOARD_SIZE / 2, center);
    context.scale(scaleX, scaleY);
    context.fillText(text, (left - right) / 2, (ascent - descent) / 2);
    context.restore();
  }
}

async function drawCover({ cover, lettering, pixels }: CoverArtRequest): Promise<string> {
  const [sprite] = await Promise.all([loadSprite(cover), loadFonts()]);
  const canvas = document.createElement("canvas");
  canvas.width = pixels;
  canvas.height = pixels;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.scale(pixels / COVER_ARTBOARD_SIZE, pixels / COVER_ARTBOARD_SIZE);
  const { fill, ink } = assistantCoverPaint(cover.background);
  context.fillStyle = fill;
  context.fillRect(0, 0, COVER_ARTBOARD_SIZE, COVER_ARTBOARD_SIZE);
  context.fillStyle = ink;
  drawTitle(context, lettering, cover.style);
  const { centerX, centerY, width, angle } = placeCoverSkip(cover);
  context.translate(centerX, centerY);
  context.rotate(angle);
  context.drawImage(
    cover.hat && cover.tone !== UNTINTED_BEANIE_TONE ? tintBeanie(sprite, cover.tone) : sprite,
    -width / 2,
    -width / 2,
    width,
    width,
  );
  return canvas.toDataURL("image/webp", 0.94);
}

interface CoverArt {
  url: string | null;
  drawing: boolean;
  readonly listeners: Set<() => void>;
}

const covers = new Map<string, CoverArt>();

/** The drawn cover as an image URL, or null until it is ready. */
export const readAssistantCoverArt = (key: string): string | null => covers.get(key)?.url ?? null;

/** Draws the cover `key` names if nothing has, and calls `listener` once it is ready. */
export function subscribeAssistantCoverArt(key: string, listener: () => void): () => void {
  const art = covers.get(key) ?? { url: null, drawing: false, listeners: new Set() };
  // Moves it to the end, so the front of the map holds the covers unused for longest.
  covers.delete(key);
  covers.set(key, art);
  art.listeners.add(listener);
  if (art.url === null && !art.drawing) {
    art.drawing = true;
    void drawCover(JSON.parse(key) as CoverArtRequest).then(
      (url) => {
        art.url = url;
        art.drawing = false;
        for (const notify of art.listeners) notify();
      },
      // The plain background stays, and the next subscriber tries again.
      () => {
        art.drawing = false;
      },
    );
  }
  return () => {
    art.listeners.delete(listener);
    const unused = [...covers].filter(([, { listeners }]) => listeners.size === 0);
    for (const [oldest] of unused.slice(0, Math.max(0, unused.length - MAX_UNUSED_COVERS))) {
      covers.delete(oldest);
    }
  };
}
