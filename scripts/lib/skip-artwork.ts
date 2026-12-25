import sharp, { type Color, type Sharp } from "sharp";

import { SKIP_MARK_PATH, SKIP_MARK_VIEW_BOX } from "../../packages/client-runtime/src/skipMark.ts";
import { layers, motion } from "../../packages/client-runtime/src/welcomeMotion.ts";

export type WelcomeLayerName = (typeof layers)[number]["name"];
type Scheme = "light" | "dark";

const MAC_CANVAS = 1024;
const MAC_BODY = 824;
const MAC_SHADOW = { opacity: 0.235, sigma: 20, offsetY: 8 };
const ANDROID_CANVAS = 432;
const NOTIFICATION_CANVAS = 96;
const WELCOME_SCALE = 3;
const WELCOME_SIZE = { width: 640, height: 380 };
const WELCOME_MARK_SIZE = { width: 420, height: 324 };
const WELCOME_BACKGROUND = { dark: "#000000", light: "#ffffff" } as const;

const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

// Apple's continuous corner, as multiples of the corner radius.
const CORNER = [
  [1.528665, 0],
  [1.088493, 0, 0.868407, 0, 0.631494, 0.074911],
  [0.372824, 0.16906, 0.16906, 0.372824, 0.074911, 0.631494],
  [0, 0.868407, 0, 1.088493, 0, 1.528665],
] as const;
const CORNER_RADIUS = 0.26;

function squirclePath(size: number) {
  const radius = size * CORNER_RADIUS;
  const place = (turn: number, values: ReadonlyArray<number>) => {
    const points: string[] = [];
    for (let index = 0; index < values.length; index += 2) {
      const x = values[index]! * radius;
      const y = values[index + 1]! * radius;
      const [px, py] = [
        [x, y],
        [y, size - x],
        [size - x, size - y],
        [size - y, x],
      ][turn]!;
      points.push(`${px!.toFixed(3)} ${py!.toFixed(3)}`);
    }
    return points.join(" ");
  };
  return [0, 1, 2, 3]
    .map((turn) => {
      const [start, ...curves] = CORNER;
      return `${turn === 0 ? "M" : "L"}${place(turn, start)}${curves
        .map((curve) => `C${place(turn, curve)}`)
        .join("")}`;
    })
    .join("")
    .concat("Z");
}

const squircleSvg = (size: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><path d="${squirclePath(size)}"/></svg>`,
  );

const png = (image: Sharp) => image.png({ compressionLevel: 9 }).toBuffer();

const canvas = (width: number, height: number, background: Color = TRANSPARENT) =>
  sharp({ create: { width, height, channels: 4, background } });

/** The approved portrait crop on a solid tile, clipped to the platform icon shape. */
export async function renderIconTile(portrait: Buffer, background: string, size: number) {
  const art = await sharp(portrait).flatten({ background }).resize(size, size).toBuffer();
  return png(
    sharp(art)
      .ensureAlpha()
      .composite([{ input: squircleSvg(size), blend: "dest-in" }]),
  );
}

/** The macOS safe area: an 824px body with its shadow in the surrounding 100px. */
export async function renderMacIcon(portrait: Buffer, background: string) {
  const inset = (MAC_CANVAS - MAC_BODY) / 2;
  const body = await renderIconTile(portrait, background, MAC_BODY);
  const shadow = await canvas(MAC_CANVAS, MAC_CANVAS)
    .composite([
      {
        input: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${MAC_BODY}" height="${MAC_BODY}"><path d="${squirclePath(MAC_BODY)}" fill-opacity="${MAC_SHADOW.opacity}"/></svg>`,
        ),
        left: inset,
        top: inset + MAC_SHADOW.offsetY,
      },
    ])
    .png()
    .toBuffer();
  return png(
    sharp(await sharp(shadow).blur(MAC_SHADOW.sigma).png().toBuffer()).composite([
      { input: body, left: inset, top: inset },
    ]),
  );
}

/** The portrait without its empty margins, for logos that sit beside text. */
export async function renderLogo(portrait: Buffer, height: number) {
  const trimmed = await sharp(portrait).trim().png().toBuffer();
  return png(sharp(trimmed).resize({ height }));
}

export async function renderAndroidForeground(portrait: Buffer) {
  // Launchers show the central 288px and shift it for parallax, so the body runs past that edge.
  const size = 320;
  const input = await sharp(portrait).resize(size, size).png().toBuffer();
  return png(
    canvas(ANDROID_CANVAS, ANDROID_CANVAS).composite([
      { input, left: (ANDROID_CANVAS - size) / 2, top: 380 - size },
    ]),
  );
}

async function renderMark(size: number, markSize: number) {
  const input = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${markSize}" height="${markSize}" viewBox="${SKIP_MARK_VIEW_BOX}"><path fill="#fff" d="${SKIP_MARK_PATH}"/></svg>`,
  );
  const offset = (size - markSize) / 2;
  return png(canvas(size, size).composite([{ input, left: offset, top: offset }]));
}

export const renderAndroidMonochromeIcon = () => renderMark(ANDROID_CANVAS, 188);
export const renderAndroidNotificationIcon = () => renderMark(NOTIFICATION_CANVAS, 72);

export const widgetMarkSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84" viewBox="${SKIP_MARK_VIEW_BOX}"><path d="${SKIP_MARK_PATH}"/></svg>\n`;

export function androidMarkVector() {
  const [x, y, width, height] = SKIP_MARK_VIEW_BOX.split(" ").map(Number) as [
    number,
    number,
    number,
    number,
  ];
  return `<!-- Generated by vp run icons:export. Skip's mark, full bleed, so it renders as large as other apps' status bar icons. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp"
    android:viewportWidth="${width}" android:viewportHeight="${height}">
    <group android:translateX="${-x}" android:translateY="${-y}">
        <path android:fillColor="#FFFFFFFF"
            android:pathData="${SKIP_MARK_PATH}" />
    </group>
</vector>
`;
}

export async function renderWelcomeMark(standing: Buffer) {
  const trimmed = await sharp(standing).trim().png().toBuffer();
  return png(
    sharp(trimmed).resize({ ...WELCOME_MARK_SIZE, fit: "contain", background: TRANSPARENT }),
  );
}

/** Frame 0 of the welcome animation, which the iOS launch splash hands over to. */
export async function renderWelcomeSplash(
  scheme: Scheme,
  sources: Readonly<Record<WelcomeLayerName, Buffer>>,
) {
  const width = WELCOME_SIZE.width * WELCOME_SCALE;
  const height = WELCOME_SIZE.height * WELCOME_SCALE;
  const images = await Promise.all(
    layers.map(async (layer) => {
      const frame = motion(layer, 0);
      if (frame.opacity === 0) return "";
      const data = await sharp(sources[layer.name]).png().toBuffer();
      const [x, y] = [layer.width / 2, layer.height / 2];
      return `<g opacity="${frame.opacity}" transform="translate(${frame.x + x} ${frame.y + y}) rotate(${(frame.rotation * 180) / Math.PI}) scale(${frame.scaleX} ${frame.scaleY})"><image x="${-x}" y="${-y}" width="${layer.width}" height="${layer.height}" preserveAspectRatio="none" href="data:image/png;base64,${data.toString("base64")}"/></g>`;
    }),
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${WELCOME_SIZE.width} ${WELCOME_SIZE.height}">${images.join("")}</svg>`;
  return png(
    sharp(Buffer.from(svg), { unlimited: true })
      .flatten({ background: WELCOME_BACKGROUND[scheme] })
      .removeAlpha(),
  );
}
