"""Renders docs/assets/social-preview.png (1280x640) for GitHub's social preview.

    python3 scripts/assets/make_social.py path/to/Anton-Regular.ttf

Needs Pillow and the Anton TTF from the official Google Fonts repo (OFL-licensed):
https://github.com/google/fonts/blob/main/ofl/anton/Anton-Regular.ttf
The font file is not committed here. Download it next to its OFL.txt if you
regenerate the image.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[2] / "docs" / "assets" / "social-preview.png"
INK, CREAM, TAUPE, OXBLOOD, MUTED = "#141414", "#e8dfcc", "#5a554c", "#6e2a26", "#a59e8f"


def cream_at(opacity):
    """Cream drawn at the given opacity over the ink background, as a solid color."""
    ink, cream = (0x14, 0x14, 0x14), (0xE8, 0xDF, 0xCC)
    return tuple(round(c * opacity + i * (1 - opacity)) for c, i in zip(cream, ink))


def font(paths, size):
    for p in paths:
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            continue
    raise SystemExit(f"no usable font in {paths}")


def main():
    if len(sys.argv) < 2 or not sys.argv[1].lower().endswith(".ttf"):
        raise SystemExit("usage: make_social.py path/to/Anton-Regular.ttf (see the docstring for where to get it)")
    display = [sys.argv[1]]
    mono = ["/System/Library/Fonts/Menlo.ttc", "/Library/Fonts/Menlo.ttc"]
    img = Image.new("RGB", (1280, 640), INK)
    d = ImageDraw.Draw(img)
    d.rectangle([40, 40, 1240, 600], outline="#3a3733", width=2)
    # Badge
    d.rounded_rectangle([90, 92, 690, 132], radius=20, outline="#6b6559", width=2)
    d.ellipse([108, 105, 122, 119], fill=OXBLOOD, outline=CREAM, width=1)
    d.text((138, 102), "DOORMAN · INBOUND LEAD ROUTING", font=font(mono, 20), fill=CREAM)
    # Headline: two lines, first muted
    big = font(display, 92)
    d.text((86, 152), "EVERY DEMO REQUEST.", font=big, fill=TAUPE)
    d.text((86, 254), "THE RIGHT NEXT STEP.", font=big, fill=CREAM)
    headline_top = d.textbbox((86, 152), "EVERY DEMO REQUEST.", font=big)[1]
    small = font(mono, 24)
    subtitle = cream_at(0.70)
    d.text((90, 404), "Enrich with Apollo · score against your ICP · route in ~1.2s", font=small, fill=subtitle)
    d.text((90, 442), "on the form you already have", font=small, fill=subtitle)
    # Stat block in the right third, top-aligned with the headline.
    right = 1190
    stat_font = font(display, 128)
    l, t, r, b = d.textbbox((0, 0), "80%", font=stat_font)
    d.text((right - r, headline_top - t), "80%", font=stat_font, fill=CREAM)
    stat_bottom = headline_top + (b - t)
    d.text((right, stat_bottom + 34), "HOLDOUT ACCURACY", font=font(mono, 20), fill=cream_at(0.70), anchor="rs")
    # Result chips; labels and the repo URL share one baseline.
    label_font = font(mono, 20)
    baseline = 530
    x = 90
    for label, on in [("GREAT → CALENDAR", True), ("OKAY → THANK-YOU", False), ("BAD → REDIRECT", False)]:
        w = d.textlength(label, font=label_font) + 40
        d.rectangle([x, 500, x + w, 546], fill=OXBLOOD if on else None, outline=OXBLOOD if on else "#6b6559", width=2)
        d.text((x + 20, baseline), label, font=label_font, fill=CREAM if on else MUTED, anchor="ls")
        x += w + 16
    d.text((right, baseline), "github.com/akshayiyer23/doorman", font=font(mono, 18), fill=cream_at(0.50), anchor="rs")
    img.save(OUT, optimize=True)
    print(f"{OUT.name}: {img.size}, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
