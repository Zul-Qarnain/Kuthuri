#!/usr/bin/env python3
"""Generate the Kuthuri app icon set (arch mark: deep green rounded square + marigold arch).

Requires Pillow (PIL). Produces, next to this script's ../src-tauri/icons/:
  32x32.png, 128x128.png, 128x128@2x.png (256px), icon.png (512px)

For the full Tauri icon set (.ico/.icns/...), run: cargo tauri icon <source.png>
"""

from pathlib import Path

from PIL import Image, ImageDraw

GREEN = (14, 77, 58, 255)  # #0E4D3A
MARIGOLD = (233, 161, 59, 255)  # #E9A13B
SS = 4  # supersampling factor for smooth edges

OUT_DIR = Path(__file__).resolve().parent.parent / "src-tauri" / "icons"


def draw_arch(draw: ImageDraw.ImageDraw, size: int, color, width_ratio: float, height_ratio: float) -> None:
    """Draw a filled arch (niche) shape: rectangle body + semicircular top, legs to the bottom."""
    cx = size / 2
    w = size * width_ratio
    h = size * height_ratio
    bottom = size * 0.86
    top = bottom - h
    radius = w / 2
    draw.rectangle([cx - radius, top + radius, cx + radius, bottom], fill=color)
    draw.pieslice([cx - radius, top, cx + radius, top + 2 * radius], 180, 360, fill=color)


def make_icon(px: int, path: Path) -> None:
    size = px * SS
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=GREEN)
    # marigold arch ring: outer arch, then inner cutout in background green
    draw_arch(draw, size, MARIGOLD, 0.56, 0.62)
    draw_arch(draw, size, GREEN, 0.28, 0.40)
    img = img.resize((px, px), Image.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path)
    print(f"wrote {path} ({px}x{px})")


if __name__ == "__main__":
    make_icon(32, OUT_DIR / "32x32.png")
    make_icon(128, OUT_DIR / "128x128.png")
    make_icon(256, OUT_DIR / "128x128@2x.png")
    make_icon(512, OUT_DIR / "icon.png")
