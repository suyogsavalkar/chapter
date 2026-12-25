#!/usr/bin/env node

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Command from "effect/cli/Command";
import * as Flag from "effect/cli/Flag";

import {
  BRAND_ASSET_PATHS,
  BRAND_ICON_BACKGROUNDS,
  DEVELOPMENT_PUBLIC_ICON_OVERRIDES,
  type WebAssetBrand,
} from "./lib/brand-assets.ts";
import { encodePngIco, WINDOWS_ICON_SIZES } from "./lib/icon-export.ts";
import {
  androidMarkVector,
  renderAndroidForeground,
  renderAndroidMonochromeIcon,
  renderAndroidNotificationIcon,
  renderIconTile,
  renderLogo,
  renderMacIcon,
  renderWelcomeMark,
  renderWelcomeSplash,
  widgetMarkSvg,
} from "./lib/skip-artwork.ts";

interface VariantOutputs {
  readonly iconComposerProject: string;
  readonly ios: string;
  readonly macos: string;
  readonly universal: string;
  readonly appleTouch: string;
  readonly webIcon192: string;
  readonly webIcon512: string;
  readonly favicon16: string;
  readonly favicon32: string;
  readonly faviconIco: string;
  readonly windowsIco: string;
}

export class IconExportFileSystemError extends Schema.TaggedError<IconExportFileSystemError>()(
  "IconExportFileSystemError",
  {
    operation: Schema.Literals([
      "resolve-repository-root",
      "check-path",
      "read-file",
      "make-directory",
      "make-temp-file",
      "write-file",
      "rename-file",
    ]),
    path: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Icon export file-system operation '${this.operation}' failed for ${this.path}.`;
  }
}

export class IconExportRenderError extends Schema.TaggedError<IconExportRenderError>()(
  "IconExportRenderError",
  {
    artwork: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Failed to render ${this.artwork}.`;
  }
}

export class IconExportAssetsStaleError extends Schema.TaggedError<IconExportAssetsStaleError>()(
  "IconExportAssetsStaleError",
  {
    paths: Schema.Array(Schema.String),
  },
) {
  override get message(): string {
    return `Generated icon assets are stale:\n${this.paths.map((path) => `- ${path}`).join("\n")}`;
  }
}

const ICON_VARIANTS = {
  development: {
    iconComposerProject: BRAND_ASSET_PATHS.developmentIconComposerProject,
    ios: BRAND_ASSET_PATHS.developmentIosIconPng,
    macos: BRAND_ASSET_PATHS.developmentDesktopIconPng,
    universal: BRAND_ASSET_PATHS.developmentUniversalIconPng,
    appleTouch: BRAND_ASSET_PATHS.developmentWebAppleTouchIconPng,
    webIcon192: BRAND_ASSET_PATHS.developmentWebIcon192Png,
    webIcon512: BRAND_ASSET_PATHS.developmentWebIcon512Png,
    favicon16: BRAND_ASSET_PATHS.developmentWebFavicon16Png,
    favicon32: BRAND_ASSET_PATHS.developmentWebFavicon32Png,
    faviconIco: BRAND_ASSET_PATHS.developmentWebFaviconIco,
    windowsIco: BRAND_ASSET_PATHS.developmentWindowsIconIco,
  },
  nightly: {
    iconComposerProject: BRAND_ASSET_PATHS.nightlyIconComposerProject,
    ios: BRAND_ASSET_PATHS.nightlyIosIconPng,
    macos: BRAND_ASSET_PATHS.nightlyMacIconPng,
    universal: BRAND_ASSET_PATHS.nightlyLinuxIconPng,
    appleTouch: BRAND_ASSET_PATHS.nightlyWebAppleTouchIconPng,
    webIcon192: BRAND_ASSET_PATHS.nightlyWebIcon192Png,
    webIcon512: BRAND_ASSET_PATHS.nightlyWebIcon512Png,
    favicon16: BRAND_ASSET_PATHS.nightlyWebFavicon16Png,
    favicon32: BRAND_ASSET_PATHS.nightlyWebFavicon32Png,
    faviconIco: BRAND_ASSET_PATHS.nightlyWebFaviconIco,
    windowsIco: BRAND_ASSET_PATHS.nightlyWindowsIconIco,
  },
  production: {
    iconComposerProject: BRAND_ASSET_PATHS.productionIconComposerProject,
    ios: BRAND_ASSET_PATHS.productionIosIconPng,
    macos: BRAND_ASSET_PATHS.productionMacIconPng,
    universal: BRAND_ASSET_PATHS.productionLinuxIconPng,
    appleTouch: BRAND_ASSET_PATHS.productionWebAppleTouchIconPng,
    webIcon192: BRAND_ASSET_PATHS.productionWebIcon192Png,
    webIcon512: BRAND_ASSET_PATHS.productionWebIcon512Png,
    favicon16: BRAND_ASSET_PATHS.productionWebFavicon16Png,
    favicon32: BRAND_ASSET_PATHS.productionWebFavicon32Png,
    faviconIco: BRAND_ASSET_PATHS.productionWebFaviconIco,
    windowsIco: BRAND_ASSET_PATHS.productionWindowsIconIco,
  },
} as const satisfies Record<WebAssetBrand, VariantOutputs>;

const RepositoryRoot = Effect.service(Path.Path).pipe(
  Effect.flatMap((path) => path.fromFileUrl(new URL("..", import.meta.url))),
  Effect.mapError(
    (cause) =>
      new IconExportFileSystemError({
        operation: "resolve-repository-root",
        path: new URL("..", import.meta.url).pathname,
        cause,
      }),
  ),
);

const MOBILE_ASSETS = "apps/mobile/assets";

const render = (artwork: string, run: () => Promise<Buffer>) =>
  Effect.tryPromise({
    try: run,
    catch: (cause) => new IconExportRenderError({ artwork, cause }),
  });

const readRepositoryFile = Effect.fn("iconExport.readRepositoryFile")(function* (
  repositoryRoot: string,
  relativePath: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const filePath = path.join(repositoryRoot, relativePath);
  return Buffer.from(
    yield* fs
      .readFile(filePath)
      .pipe(
        Effect.mapError(
          (cause) =>
            new IconExportFileSystemError({ operation: "read-file", path: filePath, cause }),
        ),
      ),
  );
});

const renderVariant = Effect.fn("iconExport.renderVariant")(function* (
  brand: WebAssetBrand,
  portrait: Buffer,
) {
  const outputs = ICON_VARIANTS[brand];
  const background = BRAND_ICON_BACKGROUNDS[brand];
  const tile = (size: number) =>
    render(`the ${brand} ${size}px icon`, () => renderIconTile(portrait, background, size));

  const large = yield* tile(1024);
  const ico = encodePngIco(
    yield* Effect.forEach(WINDOWS_ICON_SIZES, (size) =>
      tile(size).pipe(Effect.map((contents) => ({ size, contents }))),
    ),
  );

  return [
    [`${outputs.iconComposerProject}/Assets/skip.png`, portrait],
    [outputs.ios, large],
    [outputs.universal, large],
    [
      outputs.macos,
      yield* render(`the ${brand} macOS icon`, () => renderMacIcon(portrait, background)),
    ],
    [outputs.appleTouch, yield* tile(180)],
    [outputs.webIcon192, yield* tile(192)],
    [outputs.webIcon512, yield* tile(512)],
    [outputs.favicon16, yield* tile(16)],
    [outputs.favicon32, yield* tile(32)],
    [outputs.faviconIco, ico],
    [outputs.windowsIco, ico],
  ] as const;
});

const renderLogos = Effect.fn("iconExport.renderLogos")(function* (portrait: Buffer) {
  const logo = (height: number) =>
    render(`the ${height}px logo`, () => renderLogo(portrait, height));
  return [
    [BRAND_ASSET_PATHS.logoPng, yield* logo(192)],
    [`${MOBILE_ASSETS}/widget/skip.png`, yield* logo(18)],
    [`${MOBILE_ASSETS}/widget/skip@2x.png`, yield* logo(36)],
    [`${MOBILE_ASSETS}/widget/skip@3x.png`, yield* logo(54)],
    [`${MOBILE_ASSETS}/widget/skip-mark.svg`, Buffer.from(widgetMarkSvg())],
  ] as const;
});

const renderAndroid = Effect.fn("iconExport.renderAndroid")(function* (portrait: Buffer) {
  return [
    [
      `${MOBILE_ASSETS}/android-icon-foreground.png`,
      yield* render("the Android foreground", () => renderAndroidForeground(portrait)),
    ],
    [
      `${MOBILE_ASSETS}/android-icon-mark.png`,
      yield* render("the Android themed icon", renderAndroidMonochromeIcon),
    ],
    [
      `${MOBILE_ASSETS}/android-notification-icon.png`,
      yield* render("the Android notification icon", renderAndroidNotificationIcon),
    ],
    [
      "apps/mobile/modules/t3-agent-notifications/android/src/main/res/drawable/agent_activity_mark.xml",
      Buffer.from(androidMarkVector()),
    ],
  ] as const;
});

const renderWelcome = Effect.fn("iconExport.renderWelcome")(function* (repositoryRoot: string) {
  const standing = yield* readRepositoryFile(repositoryRoot, BRAND_ASSET_PATHS.skipStandingPng);
  const mark = yield* render("the welcome artwork", () => renderWelcomeMark(standing));
  const schemes = yield* Effect.forEach(["dark", "light"] as const, (scheme) =>
    Effect.gen(function* () {
      const directory = `${MOBILE_ASSETS}/welcome-motion${scheme === "light" ? "/light" : ""}`;
      const read = (file: string) => readRepositoryFile(repositoryRoot, `${directory}/${file}`);
      const sources = yield* Effect.all({
        horizon: read("horizon.jpg"),
        orbits: read("orbits.png"),
        light: read("light.png"),
        trail: read("trail.png"),
        spark: read("spark.png"),
      });
      const splash = yield* render(`the ${scheme} launch splash`, () =>
        renderWelcomeSplash(scheme, { ...sources, mark }),
      );
      return [
        [`${directory}/mark.png`, mark],
        [`${MOBILE_ASSETS}/splash/welcome-${scheme}.png`, splash],
      ] as const;
    }),
  );
  return schemes.flat();
});

const writeAtomically = Effect.fn("iconExport.writeAtomically")(function* (
  repositoryRoot: string,
  relativePath: string,
  contents: Buffer,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const targetPath = path.join(repositoryRoot, relativePath);
  const targetDirectory = path.dirname(targetPath);
  yield* fs.makeDirectory(targetDirectory, { recursive: true }).pipe(
    Effect.mapError(
      (cause) =>
        new IconExportFileSystemError({
          operation: "make-directory",
          path: targetDirectory,
          cause,
        }),
    ),
  );
  const temporaryPath = yield* fs
    .makeTempFileScoped({
      directory: targetDirectory,
      prefix: ".chapter-icon-export-",
      suffix: ".tmp",
    })
    .pipe(
      Effect.mapError(
        (cause) =>
          new IconExportFileSystemError({
            operation: "make-temp-file",
            path: targetDirectory,
            cause,
          }),
      ),
    );
  yield* fs.writeFile(temporaryPath, contents).pipe(
    Effect.mapError(
      (cause) =>
        new IconExportFileSystemError({
          operation: "write-file",
          path: temporaryPath,
          cause,
        }),
    ),
  );
  yield* fs.rename(temporaryPath, targetPath).pipe(
    Effect.mapError(
      (cause) =>
        new IconExportFileSystemError({
          operation: "rename-file",
          path: targetPath,
          cause,
        }),
    ),
  );
});

const isCurrent = Effect.fn("iconExport.isCurrent")(function* (
  repositoryRoot: string,
  relativePath: string,
  expected: Buffer,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const targetPath = path.join(repositoryRoot, relativePath);
  const exists = yield* fs.exists(targetPath).pipe(
    Effect.mapError(
      (cause) =>
        new IconExportFileSystemError({
          operation: "check-path",
          path: targetPath,
          cause,
        }),
    ),
  );
  if (!exists) return false;

  const actual = yield* fs.readFile(targetPath).pipe(
    Effect.mapError(
      (cause) =>
        new IconExportFileSystemError({
          operation: "read-file",
          path: targetPath,
          cause,
        }),
    ),
  );
  return Buffer.from(actual).equals(expected);
});

export const exportBrandIcons = Effect.fn("exportBrandIcons")(function* (checkOnly: boolean) {
  const repositoryRoot = yield* RepositoryRoot;
  const portrait = yield* readRepositoryFile(repositoryRoot, BRAND_ASSET_PATHS.skipPortraitPng);

  const generated = new Map<string, Buffer>([
    ...(yield* renderVariant("development", portrait)),
    ...(yield* renderVariant("nightly", portrait)),
    ...(yield* renderVariant("production", portrait)),
    ...(yield* renderLogos(portrait)),
    ...(yield* renderAndroid(portrait)),
    ...(yield* renderWelcome(repositoryRoot)),
  ]);

  for (const override of DEVELOPMENT_PUBLIC_ICON_OVERRIDES) {
    const sourceContents = generated.get(override.sourceRelativePath);
    if (sourceContents === undefined) {
      return yield* Effect.die(
        new Error(`Generated development web icon is missing: ${override.sourceRelativePath}`),
      );
    }
    generated.set(override.targetRelativePath, sourceContents);
  }

  if (checkOnly) {
    const stale = yield* Effect.filter(
      [...generated.entries()],
      ([relativePath, contents]) =>
        isCurrent(repositoryRoot, relativePath, contents).pipe(Effect.map((current) => !current)),
      { concurrency: "unbounded" },
    );
    if (stale.length > 0) {
      return yield* new IconExportAssetsStaleError({
        paths: stale.map(([relativePath]) => relativePath),
      });
    }
    yield* Console.log(`All ${generated.size} generated icon assets are current.`);
    return;
  }

  yield* Effect.forEach(
    generated,
    ([relativePath, contents]) => writeAtomically(repositoryRoot, relativePath, contents),
    { concurrency: 1, discard: true },
  );
  yield* Console.log(`Updated ${generated.size} generated icon assets.`);
});

export const exportBrandIconsCommand = Command.make(
  "export-brand-icons",
  {
    check: Flag.Boolean("check").pipe(
      Flag.withDescription("Verify generated icon assets without modifying files."),
      Flag.withDefault(false),
    ),
  },
  ({ check }) => exportBrandIcons(check).pipe(Effect.scoped),
).pipe(
  Command.withDescription(
    "Export the application icons, logos, and launch artwork from the Skip renders.",
  ),
);

if (import.meta.main) {
  Command.run(exportBrandIconsCommand, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
