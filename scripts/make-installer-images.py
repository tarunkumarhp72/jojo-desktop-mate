"""Draws the Windows installer side image from the jojo icon (needs Pillow).

    python scripts/make-installer-images.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RESOURCES = Path(__file__).resolve().parent.parent / "resources"
SIZE = (164, 314)  # fixed by NSIS
SCALE = 4
BACKGROUND = "#f5f5f7"
INK = "#111113"
MUTED = "#71717a"


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(f"C:/Windows/Fonts/{name}", size * SCALE)


width, height = (side * SCALE for side in SIZE)
image = Image.new("RGB", (width, height), BACKGROUND)
draw = ImageDraw.Draw(image)

logo = Image.open(RESOURCES / "icon.png").convert("RGBA").resize((96 * SCALE,) * 2, Image.LANCZOS)
image.paste(logo, ((width - logo.width) // 2, 78 * SCALE), logo)

draw.text((width // 2, 204 * SCALE), "jojo", font=font("segoeuib.ttf", 22), fill=INK, anchor="mm")
draw.multiline_text(
    (width // 2, 238 * SCALE),
    "Your desk health\ncompanion",
    font=font("segoeui.ttf", 11),
    fill=MUTED,
    anchor="mm",
    align="center",
    spacing=3 * SCALE,
)

# NSIS only reads uncompressed 24-bit BMP.
image.resize(SIZE, Image.LANCZOS).save(RESOURCES / "installerSidebar.bmp")
