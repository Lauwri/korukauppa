#!/usr/bin/env python3
"""Irrottaa korukuvien taustan, jotta korut voidaan näyttää sivulla ilman kuvan omaa taustaa.

Käy läpi tuotteiden kuvat (src/content/products/*.md -> /uploads/...) ja tallentaa jokaisesta
läpinäkyvän version kansioon src/assets/cutouts/ samalla nimellä (.webp). Alkuperäinen kuva
säilyy ennallaan, ja sitä käytetään suurennoksessa ja jos irrotettua kuvaa ei vielä ole.

GitHub ajaa tämän automaattisesti, kun uusia kuvia lisätään (.github/workflows/cutouts.yml).
Omalla koneella: pip install "rembg[cpu]==2.0.91" pillow numpy && python3 scripts/make-cutouts.py
"""
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UPLOADS = ROOT / "src/assets/uploads"
CUTOUTS = ROOT / "src/assets/cutouts"
PRODUCTS = ROOT / "src/content/products"
# Muistiin, mistä alkuperäisestä kuvasta kukin irrotettu kuva on tehty. Jos kuva vaihdetaan
# toiseen samannimiseen, tiiviste muuttuu ja kuva irrotetaan uudelleen.
MANIFEST = CUTOUTS / "sources.json"
# Kasvata tätä, kun kuvien käsittely muuttuu: silloin kaikki irrotetut kuvat tehdään uudelleen.
VERSION = 2
MAX_SIDE = 1600
# Kuinka leveältä matkalta kuvan reunaan asti ulottuva osa (tikku, jolla korut riippuvat) häivytetään.
FADE = 0.17
EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def product_images():
    refs = []
    for md in sorted(PRODUCTS.glob("*.md")):
        head = md.read_text(encoding="utf-8").split("---")
        if len(head) < 3:
            continue
        for m in re.finditer(r"""^\s*-\s*["']?/?(?:src/assets/|public/)?uploads/([^"'\n]+?)["']?\s*$""", head[1], re.M):
            refs.append(m.group(1).strip())
    return list(dict.fromkeys(refs))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16]


def plan():
    """Palauttaa (halutut, tehtävät, tiivisteet): mitkä irrotetut kuvat kuuluvat olla ja mitkä puuttuvat."""
    try:
        known = json.loads(MANIFEST.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        known = {}
    wanted, todo, hashes = {}, {}, {}
    for ref in product_images():
        src = UPLOADS / ref
        if src.suffix.lower() not in EXTS or not src.is_file():
            continue
        dst = CUTOUTS / Path(ref).with_suffix(".webp")
        wanted[dst] = src
        hashes[ref] = digest(src)
        # Valmis kuva ilman merkintää oletetaan ajan tasalla olevaksi.
        if not dst.exists() or known.get("_version", 1) != VERSION or known.get(ref, hashes[ref]) != hashes[ref]:
            todo[dst] = src
    return wanted, todo, hashes


def fade_ends(cut):
    """Häivyttää pehmeästi sen, mikä jatkuu kuvan vasemman tai oikean reunan yli.

    Käytännössä tämä on tikku, jolla korut riippuvat: sen päät sulautuvat sivun taustaan
    sen sijaan että ne katkeaisivat kuvan reunaan. Korut itse pysyvät koskemattomina,
    koska häivytys tehdään vain niillä riveillä, joilla kuva koskettaa reunaa.
    """
    import numpy as np
    from PIL import Image

    a = np.asarray(cut.convert("RGBA")).astype(np.float32)
    alpha = a[..., 3] / 255
    h, w = alpha.shape
    band = max(2, round(w * 0.012))
    n = max(8, round(w * FADE))
    t = np.clip(np.arange(n) / (n - 1), 0, 1)
    ease = t * t * t * (t * (t * 6 - 15) + 10)  # pehmeä alku ja loppu, ei näkyvää rajaa
    pad = max(2, round(h * 0.012))
    kernel = np.ones(2 * pad + 1) / (2 * pad + 1)
    for side in ("left", "right"):
        edge = alpha[:, :band] if side == "left" else alpha[:, -band:]
        rows = (edge.max(1) > 0.12).astype(np.float32)
        # Levennetään hieman ylös ja alas ja pehmennetään, jotta häivytys ei ala terävästä vaakarajasta.
        rows = np.clip(np.convolve(rows, np.ones(2 * pad + 1), mode="same"), 0, 1)
        rows = np.convolve(rows, kernel, mode="same")
        ramp = np.ones(w, dtype=np.float32)
        if side == "left":
            ramp[:n] = ease
        else:
            ramp[-n:] = ease[::-1]
        alpha = alpha * (1 - rows[:, None] * (1 - ramp[None, :]))
    a[..., 3] = alpha * 255
    return Image.fromarray(a.round().astype("uint8"), "RGBA")


def main():
    wanted, todo, hashes = plan()
    if "--count" in sys.argv:
        # Vain lukumäärä, ei muutoksia: työnkulku päättää tämän perusteella, asennetaanko työkalut.
        print(len(todo))
        return 0

    # Siivotaan irrotetut kuvat, joiden alkuperäistä ei enää käytetä.
    removed = 0
    if CUTOUTS.exists():
        for old in CUTOUTS.rglob("*.webp"):
            if old not in wanted:
                old.unlink()
                removed += 1

    print(f"Tuotekuvia {len(wanted)}, käsiteltäviä {len(todo)}, poistettu {removed}.")
    if todo:
        from PIL import Image, ImageOps
        from rembg import new_session, remove

        session = new_session("isnet-general-use")
        for dst, src in todo.items():
            image = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
            image.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
            cut = fade_ends(remove(image, session=session))
            dst.parent.mkdir(parents=True, exist_ok=True)
            cut.save(dst, "WEBP", quality=88, alpha_quality=92, method=6)
            print(f"  {src.relative_to(ROOT)} -> {dst.relative_to(ROOT)} ({dst.stat().st_size // 1024} kt)")

    if wanted:
        CUTOUTS.mkdir(parents=True, exist_ok=True)
        MANIFEST.write_text(json.dumps({"_version": VERSION, **hashes}, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    elif MANIFEST.exists():
        MANIFEST.unlink()
    return 0


if __name__ == "__main__":
    sys.exit(main())
