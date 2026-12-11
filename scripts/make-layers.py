#!/usr/bin/env python3
"""Erottaa taustamaiseman kerroksiksi, jotta ne voivat liikkua eri vauhtia (parallaksi).

Lähteet: src/assets/art/originals/maisema-vaaka.png ja maisema-pysty.png.
Tulos:   src/assets/art/layers/<vaaka|pysty>-<kerros>.webp

Kerrokset takaa eteen:
  tausta  taivas, kaukaiset vaarat ja utuiset metsät (siirrettyjen osien kohdat on täytetty)
  tahdet  tähdet
  keski   kuuset, poro, kumpu ja sen kukat
  etu     kulmien lehtioksat ja etualan kukat

Kaikki kerrokset ovat alkuperäisen kuvan kokoisia ja leikattu suoraan siitä: kun ne ovat
päällekkäin paikallaan, tulos on sama kuin alkuperäinen kuva. Mitään ei ole piirretty uudelleen.

Aja uudelleen, jos maisemakuvat vaihtuvat. Uuden kuvan osat pitää silloin jakaa kerroksiin
alla olevissa asetuksissa (SCENES): python3 scripts/make-layers.py --debug näyttää löydetyt
osat numeroituina tiedostossa /tmp/<nimi>-osat.jpg.

Tarvitsee: pip install pillow numpy scipy scikit-image
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from skimage.draw import polygon as fill_polygon
from skimage.filters import apply_hysteresis_threshold
from skimage.morphology import remove_small_objects

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src/assets/art/originals"
OUT = ROOT / "src/assets/art/layers"

# Jokaiselle kuvalle: mihin kerrokseen kukin löydetty osa kuuluu.
#   points: piste (x, y) osan sisällä -> koko yhtenäinen osa kuuluu kerrokseen
#   areas:  monikulmio -> sen sisään jäävät osat kuuluvat kerrokseen (käytetään, kun eri
#           syvyydellä olevat osat koskettavat toisiaan). Myöhempi sääntö voittaa aiemman.
SCENES = {
    "vaaka": {
        "source": "maisema-vaaka",
        "rules": [
            ("keski", {"points": [(800, 500)]}),
            ("tahdet", {"points": [(1025, 145), (622, 168), (937, 264), (558, 386), (1078, 470)]}),
            ("etu", {"points": [(200, 130), (1440, 160), (230, 790), (1230, 895)]}),
            ("etu", {"areas": [[(1300, 640), (1672, 560), (1672, 941), (1240, 941), (1240, 820), (1345, 800), (1345, 770), (1300, 740)]]}),
        ],
    },
    "pysty": {
        "source": "maisema-pysty",
        "rules": [
            ("keski", {"points": [(420, 800)]}),
            # Vasemman reunan kaukaiset vaarat ja metsät koskettavat kuusta ja kukkia, mutta kuuluvat taustaan.
            ("tausta", {"areas": [[(0, 500), (262, 500), (262, 590), (240, 640), (236, 690), (224, 712), (217, 742), (217, 775), (236, 800), (236, 835), (292, 860), (292, 899), (200, 899), (172, 915), (168, 938), (146, 944), (146, 975), (100, 1000), (0, 1000)]]}),
            ("tahdet", {"points": [(585, 367), (247, 446), (557, 543), (180, 614), (696, 886)]}),
            ("etu", {"points": [(250, 75), (868, 65), (800, 213), (130, 243), (830, 1118), (800, 1458)]}),
            # Vasemman alakulman lehdet ovat kiinni kummun viivassa: rajataan ne omaksi alueekseen.
            ("etu", {"areas": [[(0, 1010), (102, 1010), (102, 1112), (200, 1160), (300, 1200), (330, 1300), (600, 1400), (600, 1530), (0, 1672)]]}),
        ],
    },
}
LAYERS = ["tahdet", "keski", "etu"]
# Maisema toistuu sivulla allekkain. Taustan alle lisätään pehmeä siirtymä (osuus kuvan korkeudesta),
# jossa lumen sävy liukuu seuraavan toiston taivaan sävyyn. Etualan lehdet häivytetään ylä- ja
# alareunasta, jotta ne eivät katkea tylppään viivaan toistojen välissä.
SEAM = 0.10
EDGE_FADE = 0.035
# Kuinka paljon osan ympäriltä otetaan mukaan (pikseliä) ja kuinka pehmeä reuna on.
GROW = {"tahdet": 10, "keski": 3, "etu": 3}
SOFT = {"tahdet": 4.0, "keski": 1.4, "etu": 1.4}


def find_parts(rgb):
    """Löytää piirretyt osat: kohdat, joissa kuva poikkeaa pehmeästä taustastaan."""
    grey = rgb.mean(-1)
    detail = ndi.gaussian_filter(np.abs(grey - ndi.gaussian_filter(grey, 5)), 0.8)
    mask = apply_hysteresis_threshold(detail, 3.2, 9)
    mask = remove_small_objects(mask, max_size=60)
    mask = ndi.binary_closing(mask, iterations=3)
    return ndi.binary_fill_holes(mask)


def fill_smooth(rgb, hole):
    """Täyttää aukot ympäröivällä taustalla niin, että väri liukuu tasaisesti aukon yli."""
    out = rgb.copy()
    known = ~hole
    # Karkea täyttö: yhä leveämpi painotettu keskiarvo tunnetuista pikseleistä.
    todo = hole.copy()
    for sigma in (3, 6, 12, 24, 48, 96, 192):
        if not todo.any():
            break
        weight = ndi.gaussian_filter(known.astype(np.float32), sigma)
        ok = todo & (weight > 0.08)
        for c in range(3):
            value = ndi.gaussian_filter(rgb[..., c] * known, sigma)
            out[..., c][ok] = (value / np.maximum(weight, 1e-6))[ok]
        todo &= ~ok
    # Tasoitus: aukon sisällä väri asettuu naapuriensa keskiarvoon, reunat pysyvät alkuperäisinä.
    for sigma, rounds in ((6, 12), (3, 12), (1.5, 16)):
        for _ in range(rounds):
            for c in range(3):
                blurred = ndi.gaussian_filter(out[..., c], sigma)
                out[..., c][hole] = blurred[hole]
    return out


def main():
    debug = "--debug" in sys.argv
    OUT.mkdir(parents=True, exist_ok=True)
    for key, scene in SCENES.items():
        rgb = np.asarray(Image.open(SRC / f"{scene['source']}.png").convert("RGB")).astype(np.float32)
        h, w = rgb.shape[:2]
        parts = find_parts(rgb)
        labels, count = ndi.label(parts)

        if debug:
            tint = np.random.RandomState(3).randint(40, 220, (count + 1, 3))
            view = rgb * 0.5 + tint[labels] * 0.5
            view[labels == 0] = rgb[labels == 0]
            sheet = Image.fromarray(view.astype(np.uint8))
            pen = ImageDraw.Draw(sheet)
            for i, box in enumerate(ndi.find_objects(labels), 1):
                if (labels[box] == i).sum() >= 400:
                    cy, cx = ndi.center_of_mass(labels[box] == i)
                    pen.text((box[1].start + cx, box[0].start + cy), f"{i} ({int(box[1].start + cx)},{int(box[0].start + cy)})", fill=(0, 0, 0))
            sheet.save(f"/tmp/{scene['source']}-osat.jpg", quality=88)

        nearest = ndi.distance_transform_edt(~parts, return_distances=False, return_indices=True)
        owner = np.full((h, w), "", dtype="<U6")
        for layer, rule in scene["rules"]:
            for x, y in rule.get("points", []):
                # Piste saa osua hieman ohi: valitaan lähin osa enintään 25 pikselin päästä.
                ny, nx = nearest[0][y, x], nearest[1][y, x]
                if (ny - y) ** 2 + (nx - x) ** 2 > 25**2:
                    sys.exit(f"{key}: pisteen ({x}, {y}) lähellä ei ole osaa. Aja --debug ja tarkista asetukset.")
                owner[labels == labels[ny, nx]] = layer
            for points in rule.get("areas", []):
                rr, cc = fill_polygon([p[1] for p in points], [p[0] for p in points], (h, w))
                inside = np.zeros((h, w), bool)
                inside[rr, cc] = True
                owner[inside & parts] = layer

        moved = np.zeros((h, w), bool)
        for layer in LAYERS:
            mine = owner == layer
            grown = ndi.binary_dilation(mine, iterations=GROW[layer])
            # Toisen kerroksen osia ei oteta mukaan, vaikka ne olisivat aivan vieressä.
            grown &= ~((owner != layer) & (owner != "") & (owner != "tausta"))
            alpha = np.clip(ndi.gaussian_filter(grown.astype(np.float32), SOFT[layer]) * 1.15, 0, 1)
            alpha[mine] = 1
            if layer == "etu":
                n = max(4, round(h * EDGE_FADE))
                t = np.clip(np.arange(n) / (n - 1), 0, 1)
                ease = t * t * (3 - 2 * t)
                alpha[:n] *= ease[:, None]
                alpha[-n:] *= ease[::-1][:, None]
            image = np.dstack([rgb, alpha * 255]).round().astype(np.uint8)
            Image.fromarray(image, "RGBA").save(OUT / f"{key}-{layer}.webp", quality=92, alpha_quality=100, method=6, exact=False)
            moved |= ndi.binary_dilation(alpha > 0.02, iterations=5)
            print(f"{key}-{layer}: {mine.mean() * 100:.1f} % kuvasta")

        base = fill_smooth(rgb, moved)
        # Siirtymäkaista taustan alle: alareunan sävystä seuraavan toiston yläreunan sävyyn.
        m = round(h * SEAM)
        bottom, top = base[-6:].mean(0), base[:6].mean(0)
        bottom_soft = np.stack([ndi.gaussian_filter1d(bottom[:, c], 30, mode="nearest") for c in range(3)], -1)
        top_soft = np.stack([ndi.gaussian_filter1d(top[:, c], 30, mode="nearest") for c in range(3)], -1)
        t = np.linspace(0, 1, m)[:, None, None]
        strip = bottom_soft[None] * (1 - t * t * (3 - 2 * t)) + top_soft[None] * (t * t * (3 - 2 * t))
        k = min(24, m // 3)
        into = np.linspace(0, 1, k)[:, None, None]
        strip[:k] = bottom[None] * (1 - into) + strip[:k] * into
        base = np.concatenate([base, strip], 0)
        Image.fromarray(base.round().astype(np.uint8), "RGB").save(OUT / f"{key}-tausta.webp", quality=94, method=6)
        print(f"{key}-tausta: täytetty {moved.mean() * 100:.1f} % kuvasta")


if __name__ == "__main__":
    main()
