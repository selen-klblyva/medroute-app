"""Build web/mobile brand assets from the official design files (docs/design).

The logo is NEVER redrawn: it is cropped from the sharpest mockup, its background
is keyed out to transparent (with colour decontamination of edge pixels), and it
is upscaled with LANCZOS on premultiplied alpha.

Run (needs Pillow + numpy; kept out of backend requirements on purpose):
    py -3.12 -m venv .tools && .tools\\Scripts\\python.exe -m pip install pillow numpy
    .tools\\Scripts\\python.exe scripts\\design_assets.py [--preview DIR]
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
D = ROOT / "docs" / "design"
WEB = ROOT / "web" / "public" / "design"
MOB = ROOT / "mobile" / "assets"

NAVY = (13, 39, 57)        # dispatcher sidebar, sampled from 04
WHITE = (255, 255, 255)

# Candidate logo sources: (file, rough crop box). The script measures each one.
LOGO_SOURCES = [
    ("04-platform-b2c-b2g-b2b.jpg", (30, 8, 392, 88)),
    ("02-mobile-az.jpg", (58, 8, 412, 88)),
    ("01-overview.jpg", (38, 12, 358, 82)),
    ("logo.png", None),
]

# Illustration crops (file, box, output name). Rectangular, background kept.
CROPS = [
    ("04-platform-b2c-b2g-b2b.jpg", (1052, 0, 1536, 118), "hero-skyline.png"),
    ("02-mobile-az.jpg", (928, 28, 1098, 130), "ambulance.png"),
    ("04-platform-b2c-b2g-b2b.jpg", (1208, 259, 1282, 307), "hospital-thumb.png"),
    ("03-dispatcher.jpg", (0, 0, 140, 74), "dispatcher-header-left.png"),
    ("03-dispatcher.jpg", (846, 0, 1062, 64), "dispatcher-header-right.png"),
]


# ---------------------------------------------------------------- helpers
def _bg_plane(rgb: np.ndarray, frame: int = 3) -> np.ndarray:
    """Fit a linear gradient (per channel) to the crop border = background estimate."""
    h, w, _ = rgb.shape
    yy, xx = np.mgrid[0:h, 0:w]
    m = np.zeros((h, w), bool)
    m[:frame], m[-frame:], m[:, :frame], m[:, -frame:] = True, True, True, True
    A = np.c_[np.ones(m.sum()), xx[m], yy[m]]
    out = np.empty_like(rgb)
    full = np.c_[np.ones(h * w), xx.ravel(), yy.ravel()]
    for c in range(3):
        y = rgb[..., c][m]
        coef, *_ = np.linalg.lstsq(A, y, rcond=None)
        keep = np.abs(A @ coef - y) < 12           # one robust pass
        coef, *_ = np.linalg.lstsq(A[keep], y[keep], rcond=None)
        out[..., c] = (full @ coef).reshape(h, w)
    return out


def _propagate(colors: np.ndarray, known: np.ndarray, steps: int = 4):
    """Spread known foreground colours outward (8-neighbour mean), `steps` px."""
    col, k = colors.copy(), known.copy()
    for _ in range(steps):
        acc = np.zeros_like(col)
        cnt = np.zeros(k.shape)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == dx == 0:
                    continue
                sk = np.roll(np.roll(k, dy, 0), dx, 1)
                sc = np.roll(np.roll(col, dy, 0), dx, 1)
                acc += sc * sk[..., None]
                cnt += sk
        new = (~k) & (cnt > 0)
        col[new] = acc[new] / cnt[new][:, None]
        k = k | new
    return col, k


def remove_background(img: Image.Image, solid_t: float = 110.0) -> Image.Image:
    rgb = np.asarray(img.convert("RGB"), float)
    bg = _bg_plane(rgb)
    d = np.linalg.norm(rgb - bg, axis=2)
    solid = d > solid_t
    # core = solid eroded by 1px; rim pixels of `solid` are still blends with bg
    core = solid.copy()
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        core &= np.roll(np.roll(solid, dy, 0), dx, 1)
    fg, known = _propagate(np.where(core[..., None], rgb, 0), core)
    v = fg - bg
    alpha = np.clip(((rgb - bg) * v).sum(2) / np.maximum((v * v).sum(2), 1e-6), 0, 1)
    alpha[~known] = 0
    alpha = np.clip((alpha - 0.12) / 0.80, 0, 1)  # JPEG noise floor (halo on dark bg)
    alpha[core] = 1
    color = np.where(core[..., None] | ~known[..., None], rgb, fg)

    # Protect the light areas inside the heart (white cross + ECG line). The ECG
    # line touches the heart edge, so a flood fill leaks; use a 4-direction hull
    # instead: inside = there is ink left, right, above AND below the pixel.
    # (The notch between the two lobes has no ink above it -> stays outside.)
    cols = solid.any(0)
    gap = _first_gap(cols)                       # column where heart ends
    ink = d[:, :gap] > 60
    inside = (np.maximum.accumulate(ink, 1) & np.maximum.accumulate(ink[:, ::-1], 1)[:, ::-1]
              & np.maximum.accumulate(ink, 0) & np.maximum.accumulate(ink[::-1], 0)[::-1])
    outside = np.ones_like(solid)
    outside[:, :gap] = ~inside
    near_out = outside.copy()                    # dilate outside by 1px
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        near_out |= np.roll(np.roll(outside, dy, 0), dx, 1)
    enclosed = np.zeros_like(solid)
    enclosed[:, :gap] = ~outside[:, :gap] & ~near_out[:, :gap]
    alpha[enclosed] = 1
    color[enclosed] = rgb[enclosed]

    out = np.dstack([np.clip(color, 0, 255), alpha * 255]).astype(np.uint8)
    res = Image.fromarray(out, "RGBA")
    return res.crop(_bbox(alpha, pad=3))


def _first_gap(cols: np.ndarray) -> int:
    """First run of >=4 empty columns after the first solid column (heart | text)."""
    start = int(np.argmax(cols))
    run = 0
    for x in range(start, len(cols)):
        run = run + 1 if not cols[x] else 0
        if run >= 4:
            return x - 2
    return len(cols)


def _bbox(alpha: np.ndarray, pad: int = 2):
    ys, xs = np.where(alpha > 0.03)
    h, w = alpha.shape
    return (max(0, xs.min() - pad), max(0, ys.min() - pad),
            min(w, xs.max() + 1 + pad), min(h, ys.max() + 1 + pad))


def upscale(img: Image.Image, k: float) -> Image.Image:
    size = (round(img.width * k), round(img.height * k))
    # Premultiplied resize avoids colour bleed from transparent pixels. No
    # sharpening: UnsharpMask on straight RGBA creates dark halos at alpha edges.
    return img.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


def sharpness(img: Image.Image, width: int = 240) -> float:
    """Laplacian variance after normalising to the same width (higher = sharper)."""
    g = img.convert("L").resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    a = np.asarray(g, float)
    lap = -4 * a[1:-1, 1:-1] + a[:-2, 1:-1] + a[2:, 1:-1] + a[1:-1, :-2] + a[1:-1, 2:]
    return float(lap.var())


def on_square(icon: Image.Image, size: int, fill_ratio: float, bg) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), bg)
    k = size * fill_ratio / max(icon.size)
    ic = icon.convert("RGBa").resize((round(icon.width * k), round(icon.height * k)),
                                     Image.LANCZOS).convert("RGBA")
    canvas.alpha_composite(ic, ((size - ic.width) // 2, (size - ic.height) // 2))
    return canvas


def preview(img: Image.Image, path: Path):
    """Asset composited on white and on dispatcher navy, side by side."""
    pad = 16
    out = Image.new("RGB", (img.width * 2 + pad * 3, img.height + pad * 2), (200, 200, 200))
    for i, bg in enumerate((WHITE, NAVY)):
        tile = Image.new("RGBA", (img.width + pad, img.height + pad), bg + (255,))
        tile.alpha_composite(img, (pad // 2, pad // 2))
        out.paste(tile.convert("RGB"), (pad // 2 + i * (img.width + pad + pad // 2), pad // 2))
    out.save(path)


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview", type=Path, help="directory for white/navy preview PNGs")
    args = ap.parse_args()
    WEB.mkdir(parents=True, exist_ok=True)
    MOB.mkdir(parents=True, exist_ok=True)

    # 1) measure every logo source (report only); the choice is pinned to 04:
    # largest native size and visually sharpest. The Laplacian metric is noisy
    # on JPEG (it ranked differently between runs), so it does not decide.
    logo = None
    for f, box in LOGO_SOURCES:
        src = Image.open(D / f).convert("RGB")
        crop = src.crop(box) if box else src
        cut = remove_background(crop)
        print(f"logo source {f:30s} trimmed {cut.size}  sharpness {sharpness(cut.convert('RGB')):7.1f}")
        if f == LOGO_SOURCES[0][0]:
            logo = cut
    print(f"-> using {LOGO_SOURCES[0][0]} ({logo.width}x{logo.height}px native)")

    logo3 = upscale(logo, 3)
    a = np.asarray(logo)[..., 3] > 8
    heart = logo.crop((0, 0, _first_gap(a.any(0)), logo.height))
    heart = heart.crop(_bbox(np.asarray(heart)[..., 3] / 255.0, pad=1))
    heart3 = upscale(heart, 3)

    logo3.save(WEB / "logo.png", optimize=True)
    heart3.save(WEB / "logo-icon.png", optimize=True)
    on_square(heart3, 256, 0.94, (0, 0, 0, 0)).save(
        WEB / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

    logo3.save(MOB / "logo.png", optimize=True)
    on_square(heart3, 1024, 0.68, WHITE + (255,)).convert("RGB").save(MOB / "icon.png")
    on_square(heart3, 1024, 0.56, (0, 0, 0, 0)).save(MOB / "adaptive-icon.png")
    splash = Image.new("RGBA", (1284, 2778), WHITE + (255,))
    k = 860 / logo3.width
    lg = logo3.convert("RGBa").resize((860, round(logo3.height * k)), Image.LANCZOS).convert("RGBA")
    splash.alpha_composite(lg, ((1284 - lg.width) // 2, (2778 - lg.height) // 2))
    splash.convert("RGB").save(MOB / "splash.png")

    # 2) illustration crops (2x LANCZOS for retina, background kept)
    for f, box, name in CROPS:
        c = Image.open(D / f).convert("RGB").crop(box)
        c = c.resize((c.width * 2, c.height * 2), Image.LANCZOS)
        c.save(WEB / name, optimize=True)
        print(f"crop {name:28s} from {f} {box} -> {c.size}")

    if args.preview:
        args.preview.mkdir(parents=True, exist_ok=True)
        preview(logo3, args.preview / "logo_white_navy.png")
        preview(heart3, args.preview / "icon_white_navy.png")
    print("done")


if __name__ == "__main__":
    main()
