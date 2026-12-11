#!/usr/bin/env python3
"""Build the full 45-icon serving set.

Inputs are the transparent copies already in spectrum-weather-icons
where they exist, else the originals in icons/src. 18 icons exist only
as RGB on a white background. This script gives
them real transparency, then writes two outputs:

  widgy/spectrum-weather-icons/<id>.png   full-size, transparent (the
                                          27 RGBA originals are copied
                                          unchanged)
  widgy/weather-widget/icons/full/<id>.png  trimmed, squared, 384 px,
                                            what the icon service serves

Three de-matting methods, by how the icon was drawn:
  solid  hard-edged white cloud on white (no edge to find, and the
         files carry JPEG noise): take the cloud outline from the
         transparent sibling with the same cloud, keep this icon's own
         coloured parts (sun, moon, drops, bolts, flakes)
  glow   white-on-white cloud with a soft halo: no usable edge, so take
         the cloud from the transparent sibling and keep only this
         icon's own saturated elements (drops, bolt, flake)
  dust   beige cloud with a soft shadow: opaque core, shadow kept as
         translucent dark
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

WW = Path(__file__).resolve().parent.parent
SRC = WW / "icons" / "src"
FULL = WW / "icons" / "full"
SPEC = WW.parent / "spectrum-weather-icons"
SIZE = 384

# hard-edged cloud art on white -> transparent sibling with the same cloud
SOLID = {1090: 1096, 1100: 1096, 1104: 1096, 1107: 1096,
         1103: 1102, 1109: 1102, 1110: 1102, 1111: 1102, 1091: 1097}
SATURATED = [1066, 1093]           # no white in the art: keep what has colour
# glow id -> (cloud donor, cut the donor off below its cloud)
GLOW = {1065: (1069, False), 1071: (1069, False), 1072: (1069, False),
        1077: (1081, False), 1086: (1064, True)}
DUST = [1085, 1094]
SINGLE_BODY = {1068, 1075, 1093}   # sun / moon alone: drawn a little smaller


def load(i):
    """Best available original: the transparent copy in the spectrum
    folder where one exists, otherwise the RGB original in icons/src."""
    spec = Image.open(SPEC / f"100003{i}.png")
    return spec if spec.mode == "RGBA" else Image.open(SRC / f"100003{i}.png")


def sat_of(rgb):
    return rgb.max(axis=2).astype(int) - rgb.min(axis=2).astype(int)


def colour_alpha(rgb):
    """Soft alpha for the coloured parts (sun, moon, drops, bolts, flakes)."""
    return np.clip((sat_of(rgb) - 12) / 40.0, 0, 1)


def cloud_bottom(tmpl):
    """Last row of the sibling's cloud body (white/grey, opaque)."""
    t = np.asarray(tmpl)
    body = (sat_of(t[..., :3]) < 25) & (t[..., 3] > 200)
    rows = np.where(body.sum(axis=1) > 0.05 * t.shape[1])[0]
    return int(rows.max())


def flat(im):
    bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
    bg.alpha_composite(im)
    return np.asarray(bg.convert("RGB"))


def align(target_rgb, tmpl, cb):
    """Best scale and shift of the sibling's cloud onto the target."""
    h, w = target_rgb.shape[:2]
    best = (-1, None)
    for scale in sorted({1.0, round(w / tmpl.width, 4)}):
        ts = tmpl.resize((round(tmpl.width * scale), round(tmpl.height * scale)), Image.LANCZOS)
        rows = min(h, int((cb + 10) * scale))
        canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        canvas.alpha_composite(ts.crop((0, 0, min(w, ts.width), min(h, ts.height))))
        B = flat(canvas).min(axis=2)[:rows] < 243
        A = target_rgb.min(axis=2)[:rows] < 243
        for dy in range(-14, 15, 2):
            for dx in range(-14, 15, 2):
                Bs = np.roll(np.roll(B, dy, axis=0), dx, axis=1)
                iou = (A & Bs).sum() / max(1, (A | Bs).sum())
                if iou > best[0]:
                    best = (iou, (scale, dx, dy))
    return best


def shift(a, dx, dy):
    """Translate without wrapping around the edges."""
    out = np.zeros_like(a)
    h, w = a.shape
    ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
    xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
    out[yd, xd] = a[ys, xs]
    return out


def dematte_solid(i):
    tmpl = load(SOLID[i]).convert("RGBA")
    rgb = np.asarray(load(i).convert("RGB"))
    h, w = rgb.shape[:2]
    cb = cloud_bottom(tmpl)
    iou, (scale, dx, dy) = align(rgb, tmpl, cb)
    ts = tmpl.resize((round(tmpl.width * scale), round(tmpl.height * scale)), Image.LANCZOS)
    canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    canvas.alpha_composite(ts.crop((0, 0, min(w, ts.width), min(h, ts.height))))
    c = np.asarray(canvas)
    ta = c[..., 3].astype(float) / 255.0
    ta[sat_of(c[..., :3]) > 40] = 0           # cloud body only: not its sun / moon
    ta[int((cb + 2) * scale):] = 0            # nor its own drops
    ta = shift(ta, dx, dy)
    alpha = np.maximum(ta, colour_alpha(rgb))
    out = np.dstack([rgb, (alpha * 255).astype(np.uint8)])
    print(f"  {i}: cloud from {SOLID[i]}, fit {iou:.2f} (scale {scale}, shift {dx},{dy})")
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def dematte_saturated(i):
    rgb = np.asarray(load(i).convert("RGB"))
    alpha = np.clip((sat_of(rgb) - 12) / 30.0, 0, 1)
    alpha = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8))
                       .filter(ImageFilter.MedianFilter(5))).astype(float) / 255.0
    col, _ = colour_to_alpha(rgb)
    mix = alpha[..., None]
    out = np.dstack([rgb * mix + col * (1 - mix), alpha * 255])
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")


def colour_to_alpha(rgb):
    """Un-composite from white: returns float RGB and 0..1 alpha."""
    rgb = rgb.astype(float)
    a = 1.0 - rgb.min(axis=2) / 255.0
    safe = np.where(a > 0, a, 1.0)[..., None]
    col = np.clip((rgb - (1.0 - a[..., None]) * 255.0) / safe, 0, 255)
    return col, a


def dematte_glow(i):
    donor_id, cut = GLOW[i]
    rgb = np.asarray(load(i).convert("RGB"))
    donor = load(donor_id).convert("RGBA")
    h, w = rgb.shape[:2]
    base = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    base.alpha_composite(donor.crop((0, 0, min(w, donor.width), min(h, donor.height))))
    b = np.asarray(base).copy()
    if cut:      # donor has its own snowflakes under the cloud: fade them out
        cb = cloud_bottom(donor)
        fade = np.clip((cb + 6 - np.arange(h)) / 12.0, 0, 1)[:, None]
        b[..., 3] = (b[..., 3] * fade).astype(np.uint8)
    out = Image.fromarray(b, "RGBA")
    if i != 1072:
        alpha = colour_alpha(rgb)
        alpha[: int(h * 0.42)] = 0             # the sun / moon come from the donor
        layer = np.dstack([rgb, (alpha * 255).astype(np.uint8)])
        out.alpha_composite(Image.fromarray(layer.astype(np.uint8), "RGBA"))
    return out


def dematte_dust(i):
    rgb = np.asarray(load(i).convert("RGB"))
    col, a = colour_to_alpha(rgb)
    core = sat_of(rgb) > 22                 # the beige art itself
    out = np.zeros(rgb.shape[:2] + (4,), float)
    blurred = np.asarray(Image.fromarray((core * 255).astype(np.uint8))
                         .filter(ImageFilter.GaussianBlur(1.2))) / 255.0
    mix = blurred[..., None]
    out[..., :3] = rgb * mix + col * (1 - mix)
    out[..., 3] = np.maximum(a * 255, blurred * 255)   # shadow stays translucent
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")


def transparent(i):
    im = load(i)
    if im.mode == "RGBA":
        return im, False
    if i in SOLID:
        return dematte_solid(i), True
    if i in SATURATED:
        return dematte_saturated(i), True
    if i in GLOW:
        return dematte_glow(i), True
    if i in DUST:
        return dematte_dust(i), True
    raise SystemExit(f"no method for RGB icon {i}")


def normalise(im, i):
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > 40)             # ignore faint shadow when framing
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    art = im.crop(box)
    fit = SIZE * (0.80 if i in SINGLE_BODY else 0.94)
    s = fit / max(art.size)
    art = art.resize((max(1, round(art.width * s)), max(1, round(art.height * s))), Image.LANCZOS)
    out = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    out.alpha_composite(art, ((SIZE - art.width) // 2, (SIZE - art.height) // 2))
    return out


def main():
    FULL.mkdir(exist_ok=True)
    ids = sorted(int(p.stem[6:]) for p in SRC.glob("100003*.png"))
    changed = 0
    for i in ids:
        im, was_rgb = transparent(i)
        if was_rgb:
            im.save(SPEC / f"100003{i}.png", optimize=True)
            changed += 1
        normalise(im, i).save(FULL / f"{i}.png", optimize=True)
    print(f"{len(ids)} icons -> {FULL.name}/ at {SIZE}px; {changed} white backgrounds removed in {SPEC.name}/")


if __name__ == "__main__":
    main()
