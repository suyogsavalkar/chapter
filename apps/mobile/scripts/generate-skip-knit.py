"""Rebuild the beanie layers AssistantCoverAvatar stacks over Skip to recolor his hat.

React Native cannot repaint pixels as the desktop canvas does, so each sprite with a beanie gets:
  <gear>-knit.webp   where the red knit is; the app tints it with the chosen color
  <gear>-shade.webp  the knit's own shadows and highlights, drawn over the tint

Run from the repository root after changing assets/skip/*1.webp:
  uv run --with numpy --with pillow python apps/mobile/scripts/generate-skip-knit.py
"""

from pathlib import Path

import numpy as np
from PIL import Image

ASSETS = Path("apps/mobile/assets/skip")


def save(name, color, alpha):
    pixels = np.dstack([color, alpha * 255]).round().clip(0, 255).astype(np.uint8)
    Image.fromarray(pixels, "RGBA").save(ASSETS / name, lossless=False, quality=90, method=6)


for gear in ("plain", "scout", "readers", "studio", "shades"):
    sprite = np.asarray(Image.open(ASSETS / f"{gear}1.webp").convert("RGBA")).astype(float)
    red, green, blue, opacity = np.moveaxis(sprite, -1, 0)

    # The same knit test and lighting as tintBeanie in apps/web/src/lib/assistantCoverArt.ts.
    knit = (red - green >= 22) & (red - blue >= 30)
    knit[int(np.ceil(len(knit) * 0.4125)) :] = False
    strength = np.where(knit, np.minimum(1, (red - green - 22) / 48), 0) * opacity / 255
    light = (red + green * 0.85) / 313
    white = np.maximum(0, blue - 38 * light)

    # tone * (1 - alpha) + gray * alpha equals the canvas's tone * light + white.
    alpha = np.maximum(np.clip(1 - light, 0, 1), white / 255)
    gray = np.divide(white, alpha, out=np.zeros_like(white), where=alpha > 0)
    save(f"{gear}-knit.webp", np.full((*knit.shape, 3), 255.0), strength)
    save(f"{gear}-shade.webp", np.repeat(gray[..., None], 3, axis=2), alpha * strength)
