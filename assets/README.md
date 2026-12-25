# Brand artwork

Skip, the plush mascot in the red beanie, is Chapter's logo. Two transparent renders are the source of truth for the generated artwork:

- `skip/skip-cutout.png`: the portrait, used for app icons and logos
- `skip/skip-full.png`: the standing pose, used in the mobile welcome artwork and launch splash

Slots that accept only one color use the vector mark in [`skipMark.ts`](../packages/client-runtime/src/skipMark.ts). The desktop and mobile apps draw it directly, and the export writes it into the native widget and notification resources. A tinted slot keeps only an image's alpha, so the full-color render would turn into a blob there.

`BRAND_ICON_BACKGROUNDS` in [`brand-assets.ts`](../scripts/lib/brand-assets.ts) gives each channel its own background, so development, nightly, and production installs stay easy to tell apart.

## Export

Run `vp run icons:export` from the repository root after changing a render, the mark, a background, or the welcome motion. It regenerates every icon, logo, and splash, including the macOS icons and the public web copies. Run `vp run icons:check` to verify that the tracked files match their sources without changing them. Neither command needs Icon Composer or macOS.

Do not edit the generated files directly.

The `app-icon.icon` projects supply the iOS app icon, which Xcode compiles with its own dark and tinted appearances. The export updates their `skip.png` layer. Each project's `icon.json` holds its own copy of the background color, so change it together with `BRAND_ICON_BACKGROUNDS`.

The disk image backgrounds in `apps/desktop/resources/dmg` embed a small copy of `skip/skip-logo.png` and are edited by hand.

## Launch splash

The iOS launch splash is frame 0 of the welcome animation in [`welcomeMotion.ts`](../packages/client-runtime/src/welcomeMotion.ts). The export draws it from the same layers and motion, so the animation starts without a jump.

## Android launcher icon

Android masks the central 72dp of a 108dp adaptive canvas, so the rounded icon tiles cannot be used directly. The foreground runs Skip past the bottom of that mask because launchers shift the layer for parallax.
