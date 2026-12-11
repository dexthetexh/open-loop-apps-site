#!/usr/bin/env python3
"""Make one 1200x630 share image per game: public/og/<slug>.png.

Reads lib/games.json, so after renaming a game or changing its tagline or accent, run:
    python3 tools/make_og_images.py
and commit the PNGs. Needs Pillow and the DejaVu Sans fonts (Debian/Ubuntu: fonts-dejavu-core),
the same font as public/og.png. Set OG_FONT_BOLD / OG_FONT_REGULAR to use other TTF files.
"""
import json
import os
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H = 1200, 630
BG_TOP, BG_BOTTOM = (4, 9, 20), (10, 18, 36)
INK, DIM, FAINT = (238, 242, 255), (159, 176, 200), (100, 116, 139)
BOLD = os.environ.get("OG_FONT_BOLD", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")
REGULAR = os.environ.get("OG_FONT_REGULAR", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def font(path, size):
    return ImageFont.truetype(path, size)


def wrap(draw, text, fnt, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = f"{cur} {w}".strip()
        if draw.textlength(t, font=fnt) <= width or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def fit_title(draw, title, width):
    # Largest size that fits on one line, else two lines at a smaller size
    for size in range(108, 63, -4):
        f = font(BOLD, size)
        if draw.textlength(title, font=f) <= width:
            return f, [title]
    for size in range(84, 47, -4):
        f = font(BOLD, size)
        lines = wrap(draw, title, f, width)
        if len(lines) <= 2:
            return f, lines
    f = font(BOLD, 48)
    return f, wrap(draw, title, f, width)[:2]


def make(game):
    accent = hex_rgb(game.get("accent", "#38bdf8"))
    img = Image.new("RGB", (W, H))
    px = ImageDraw.Draw(img)
    for y in range(H):
        t = y / (H - 1)
        px.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(BG_TOP, BG_BOTTOM)))

    # Accent glow and a large faint loop ring on the right, echoing the logo
    glow = Image.new("RGB", (W, H), (0, 0, 0))
    ImageDraw.Draw(glow).ellipse([760, -140, 1340, 440], fill=tuple(round(c * 0.35) for c in accent))
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    img = ImageChops.add(img, glow)
    ring = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    rd.arc([830, 120, 1250, 540], start=20, end=330, fill=accent + (46,), width=44)
    img = Image.alpha_composite(img.convert("RGBA"), ring)

    d = ImageDraw.Draw(img)
    # Brand row
    icon_path = ROOT / "public" / "icon-512.png"
    x0 = 80
    if icon_path.exists():
        icon = Image.open(icon_path).convert("RGBA").resize((64, 64), Image.LANCZOS)
        img.alpha_composite(icon, (x0, 64))
        d.text((x0 + 84, 96), "Open Loop Apps", font=font(BOLD, 30), fill=INK, anchor="lm")
    else:
        d.text((x0, 96), "Open Loop Apps", font=font(BOLD, 30), fill=INK, anchor="lm")

    # Genre chip
    chip_f = font(BOLD, 22)
    genre = game.get("genre", "Game").upper()
    cw = d.textlength(genre, font=chip_f) + 36
    d.rounded_rectangle([x0, 178, x0 + cw, 222], radius=22, fill=tuple(round(c * 0.22 + b * 0.78) for c, b in zip(accent, BG_TOP)), outline=accent, width=2)
    d.text((x0 + cw / 2, 200), genre, font=chip_f, fill=accent, anchor="mm")

    # Title and tagline
    tf, tlines = fit_title(d, game["title"], W - 2 * x0 - 120)
    y = 250
    line_h = round(tf.size * 1.12)
    for line in tlines:
        d.text((x0 - 4, y), line, font=tf, fill=INK)
        y += line_h
    sf = font(REGULAR, 34)
    y += 14
    for line in wrap(d, game.get("tagline", ""), sf, W - 2 * x0 - 160)[:2]:
        d.text((x0, y), line, font=sf, fill=DIM)
        y += 46

    # Footer: call to action and domain, accent bar
    cta = "Play free in your browser" if game.get("platforms", {}).get("web") else "Coming to Android"
    d.text((x0, 548), cta, font=font(BOLD, 30), fill=accent, anchor="ls")
    d.text((W - x0, 548), "openloopapps.com", font=font(REGULAR, 28), fill=FAINT, anchor="rs")
    d.rectangle([0, H - 12, W, H], fill=accent)
    return img.convert("RGB")


def main():
    games = json.loads((ROOT / "lib" / "games.json").read_text())
    out = ROOT / "public" / "og"
    out.mkdir(parents=True, exist_ok=True)
    keep = set()
    for g in games:
        p = out / f"{g['slug']}.png"
        make(g).save(p, optimize=True)
        keep.add(p.name)
        print(f"wrote {p.relative_to(ROOT)}")
    for p in out.glob("*.png"):
        if p.name not in keep:
            print(f"note: {p.relative_to(ROOT)} has no game in lib/games.json (left in place)")


if __name__ == "__main__":
    main()
