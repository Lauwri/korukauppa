#!/usr/bin/env python3
"""Pilkkoo hopeiset kehyskuvat erillisiksi kulma- ja reunakoristeiksi.

Lähteet: src/assets/art/originals/kehys-nelio.png ja kehys-pysty.png (läpinäkyvä tausta).
Tulos:   src/assets/art/pieces/*.webp, joita src/components/Sprig.astro asettelee kuvien
         ja osioiden kulmiin. Taustamaisemat (maisema-vaaka.png, maisema-pysty.png) käytetään
         sellaisinaan, Astro pienentää ne sivua rakentaessaan.

Aja uudelleen, jos kehyskuvat vaihtuvat: pip install pillow numpy && python3 scripts/make-art.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src/assets/art/originals"
OUT = ROOT / "src/assets/art/pieces"

# Jokainen pala: (lähdekuva, rajaus x0 y0 x1 y1, häivytettävät leikkausreunat pikseleinä).
# Häivytys tarvitaan siellä, missä rajaus katkaisee varren, jotta se ei pääty tylppään viivaan.
PIECES = {
    # Neliökehys
    "kulma-yv-1": ("kehys-nelio", (0, 0, 505, 366), {"right": 44, "bottom": 10}),
    "kulma-yo-1": ("kehys-nelio", (738, 0, 1254, 392), {"left": 44}),
    "kulma-av-1": ("kehys-nelio", (0, 864, 590, 1254), {"right": 34}),
    "kulma-ao-1": ("kehys-nelio", (662, 866, 1254, 1254), {"left": 34}),
    "reuna-v-1": ("kehys-nelio", (0, 466, 112, 782), {}),
    "reuna-o-1": ("kehys-nelio", (1150, 466, 1254, 786), {}),
    "nauha": ("kehys-nelio", (436, 14, 818, 128), {"left": 56, "right": 56}),
    "tahti": ("kehys-nelio", (588, 1164, 664, 1252), {}),
    # Pystykehys
    "kulma-yv-2": ("kehys-pysty", (0, 0, 582, 600), {}),
    "kulma-yo-2": ("kehys-pysty", (676, 0, 1122, 524), {"bottom": 6}),
    "kulma-av-2": ("kehys-pysty", (0, 1000, 560, 1402), {"top": 48}),
    "kulma-ao-2": ("kehys-pysty", (626, 1016, 1122, 1402), {"top": 48}),
    "reuna-v-2": ("kehys-pysty", (0, 640, 196, 1012), {"bottom": 48}),
    "reuna-o-2": ("kehys-pysty", (934, 600, 1122, 1030), {"bottom": 48}),
}


def clean(image):
    """Poistaa kuvanluonnin jättämän vaalean usvan ja värilliset reunapikselit läpinäkyvyydestä."""
    a = np.asarray(image.convert("RGBA")).astype(np.float32)
    rgb, alpha = a[..., :3], a[..., 3]
    dark = np.clip((250 - rgb.min(-1)) / 55, 0, 1)  # 0 = lähes valkoinen
    solid = np.clip((alpha - 150) / 70, 0, 1)  # täysin peittävät pikselit säilyvät
    saturation = rgb.max(-1) - rgb.min(-1)
    fringe = np.clip((saturation - 38) / 30, 0, 1) * (1 - solid)
    a[..., 3] = alpha * np.maximum(solid, dark) * (1 - fringe)
    return a


def ramp(length, size, reverse=False):
    r = np.clip(np.arange(length) / max(size, 1), 0, 1)
    return r[::-1] if reverse else r


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.webp"):
        old.unlink()
    cache = {}
    for name, (source, (x0, y0, x1, y1), fades) in PIECES.items():
        if source not in cache:
            cache[source] = clean(Image.open(SRC / f"{source}.png"))
        part = cache[source][y0:y1, x0:x1].copy()
        h, w = part.shape[:2]
        if "left" in fades:
            part[..., 3] *= ramp(w, fades["left"])[None, :]
        if "right" in fades:
            part[..., 3] *= ramp(w, fades["right"], True)[None, :]
        if "top" in fades:
            part[..., 3] *= ramp(h, fades["top"])[:, None]
        if "bottom" in fades:
            part[..., 3] *= ramp(h, fades["bottom"], True)[:, None]
        # Tiukka rajaus näkyvän sisällön ympärille, jotta asettelu kulmaan osuu kohdalleen.
        ys, xs = np.nonzero(part[..., 3] > 6)
        part = part[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
        Image.fromarray(part.round().astype(np.uint8), "RGBA").save(OUT / f"{name}.webp", lossless=True, method=6)
        print(f"{name}: {part.shape[1]} x {part.shape[0]}")


if __name__ == "__main__":
    main()
