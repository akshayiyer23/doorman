"""Renders docs/assets/social-preview.png (1280x640) for GitHub's social preview.

    python3 scripts/assets/make_social.py [path/to/Anton.woff2]

Needs Pillow. Uses Anton if a font file is given (Next.js downloads one into
.next/static/media during a build), otherwise falls back to Impact.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[2] / "docs" / "assets" / "social-preview.png"
INK, CREAM, TAUPE, OXBLOOD, MUTED = "#141414", "#e8dfcc", "#5a554c", "#6e2a26", "#a59e8f"


def font(paths, size):
    for p in paths:
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            continue
    raise SystemExit(f"no usable font in {paths}")


def main():
    display = [*sys.argv[1:], "/System/Library/Fonts/Supplemental/Impact.ttf"]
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
    d.text((86, 168), "EVERY DEMO REQUEST.", font=big, fill=TAUPE)
    d.text((86, 272), "THE RIGHT NEXT STEP.", font=big, fill=CREAM)
    small = font(mono, 24)
    d.text((90, 398), "Enrich with Apollo · score against your ICP · route in ~1.2s", font=small, fill=MUTED)
    d.text((90, 436), "on the form you already have", font=small, fill=MUTED)
    # Result chips
    x = 90
    for label, on in [("GREAT → CALENDAR", True), ("OKAY → THANK-YOU", False), ("BAD → REDIRECT", False)]:
        f = font(mono, 20)
        w = d.textlength(label, font=f) + 40
        d.rectangle([x, 500, x + w, 546], fill=OXBLOOD if on else None, outline=OXBLOOD if on else "#6b6559", width=2)
        d.text((x + 20, 510), label, font=f, fill=CREAM if on else MUTED)
        x += w + 16
    d.text((1190, 556), "github.com/akshayiyer23/doorman", font=font(mono, 18), fill="#6b6559", anchor="rs")
    img.save(OUT, optimize=True)
    print(f"{OUT.name}: {img.size}, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
