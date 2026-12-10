import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';

/**
 * Kaikki sisällönhallinnan kautta ladatut kuvat ovat kansiossa src/assets/uploads.
 * Sisältötiedostoissa niihin viitataan muodossa "/uploads/kuva.jpg".
 * Tämä apuri löytää kuvan ja antaa sen Astrolle pienennettäväksi.
 */
const modules = import.meta.glob<{ default: ImageMetadata }>(
  '/src/assets/uploads/**/*.{jpg,jpeg,png,webp,avif,gif,JPG,JPEG,PNG,WEBP,AVIF,GIF}',
  { eager: true },
);

const byKey = new Map<string, ImageMetadata>();
for (const [path, mod] of Object.entries(modules)) {
  byKey.set(path.replace('/src/assets/uploads/', '').toLowerCase(), mod.default);
}

export function resolveImage(ref?: string | null): ImageMetadata | undefined {
  if (!ref) return undefined;
  let key = String(ref).trim();
  try {
    key = decodeURIComponent(key);
  } catch {
    /* jätetään sellaisenaan */
  }
  key = key
    .replace(/^https?:\/\/[^/]+/, '')
    .replace(/^\/+/, '')
    .replace(/^(src\/assets\/|public\/)?uploads\//, '');
  return byKey.get(key.toLowerCase());
}

/**
 * Taustasta irrotetut korukuvat (scripts/make-cutouts.py tekee ne kansioon src/assets/cutouts).
 * Sama nimi kuin alkuperäisellä kuvalla, pääte .webp.
 */
const cutoutModules = import.meta.glob<{ default: ImageMetadata }>('/src/assets/cutouts/**/*.webp', { eager: true });
const cutoutByKey = new Map<string, ImageMetadata>();
for (const [path, mod] of Object.entries(cutoutModules)) {
  cutoutByKey.set(path.replace('/src/assets/cutouts/', '').replace(/\.webp$/i, '').toLowerCase(), mod.default);
}

const refKey = (ref: string) => {
  let key = String(ref).trim();
  try {
    key = decodeURIComponent(key);
  } catch {
    /* jätetään sellaisenaan */
  }
  return key
    .replace(/^https?:\/\/[^/]+/, '')
    .replace(/^\/+/, '')
    .replace(/^(src\/assets\/|public\/)?uploads\//, '')
    .toLowerCase();
};

export function resolveCutout(ref?: string | null): ImageMetadata | undefined {
  if (!ref) return undefined;
  return cutoutByKey.get(refKey(ref).replace(/\.[a-z0-9]+$/, ''));
}

export function resolveImages(refs: string[] = []): ImageMetadata[] {
  return refs.map(resolveImage).filter((x): x is ImageMetadata => Boolean(x));
}

/** Pieni neliömäinen esikatselukuva (ostoskori, some-jaot). */
export async function thumbUrl(meta: ImageMetadata | undefined, width = 240): Promise<string> {
  if (!meta) return '';
  const img = await getImage({ src: meta, width, height: Math.round(width * 1.25), fit: 'cover', format: 'webp', quality: 72 });
  return img.src;
}

export async function shareImageUrl(meta: ImageMetadata | undefined): Promise<string> {
  if (!meta) return '';
  const img = await getImage({ src: meta, width: 1200, height: 630, fit: 'cover', format: 'jpg', quality: 80 });
  return img.src;
}

/**
 * Blogin ja tekstisivujen leipätekstissä olevat kuvat (/uploads/...) vaihdetaan
 * pienennettyihin versioihin.
 */
export async function enhanceHtml(html: string): Promise<string> {
  const tags = [...html.matchAll(/<img\b[^>]*>/g)];
  let out = html;
  for (const [tag] of tags) {
    const src = tag.match(/\bsrc="([^"]+)"/)?.[1];
    const alt = tag.match(/\balt="([^"]*)"/)?.[1] ?? '';
    const meta = resolveImage(src);
    if (!meta) continue;
    const widths = [480, 800, 1200].filter((w) => w <= meta.width);
    if (!widths.length) widths.push(meta.width);
    const img = await getImage({ src: meta, widths, format: 'webp', quality: 76 });
    const fallback = await getImage({ src: meta, width: Math.min(1200, meta.width), format: 'webp', quality: 76 });
    out = out.replace(
      tag,
      `<img src="${fallback.src}" srcset="${img.srcSet.attribute}" sizes="(min-width: 760px) 720px, 92vw" alt="${alt}" width="${fallback.attributes.width}" height="${fallback.attributes.height}" loading="lazy" decoding="async">`,
    );
  }
  return out;
}
