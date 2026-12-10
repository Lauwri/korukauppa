import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import { resolveImage, resolveCutout } from './images';

export interface Stone {
  id: string;
  name: string;
  color: string;
  summary: string;
  order: number;
  entry: CollectionEntry<'stones'>;
  count: number;
}

export interface Product {
  id: string;
  title: string;
  price: number;
  category: string;
  status: 'available' | 'reserved' | 'sold';
  featured: boolean;
  date: Date;
  stoneIds: string[];
  stones: Stone[];
  /** Alkuperäiset valokuvat (suurennos, some-jaot). */
  images: ImageMetadata[];
  /** Sivulla näytettävät kuvat: taustasta irrotettu versio, tai alkuperäinen jos sitä ei vielä ole. */
  shots: { image: ImageMetadata; cut: boolean }[];
  paymentLink: string;
  path: string;
  entry: CollectionEntry<'products'>;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/å/g, 'a')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** "src/content/stones/kuukivi.md" → "kuukivi" */
const stoneRef = (ref: string) => slug((ref.split('/').pop() ?? ref).replace(/\.(md|mdx|json|ya?ml)$/i, ''));

let cache: Promise<{ products: Product[]; stones: Stone[] }> | undefined;

async function load() {
  const [productEntries, stoneEntries] = await Promise.all([getCollection('products'), getCollection('stones')]);

  const stones: Stone[] = stoneEntries
    .map((entry) => ({
      id: entry.id,
      name: entry.data.name || entry.id,
      color: entry.data.color,
      summary: entry.data.summary,
      order: entry.data.order,
      entry,
      count: 0,
    }))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'fi'));
  const stoneById = new Map(stones.map((s) => [s.id, s]));
  const stoneByName = new Map(stones.map((s) => [slug(s.name), s]));

  const products: Product[] = productEntries
    .filter((entry) => entry.data.title)
    .map((entry) => {
      const linked = entry.data.stones
        .map((ref) => stoneById.get(stoneRef(ref)) ?? stoneByName.get(slug(ref)))
        .filter((s): s is Stone => Boolean(s));
      const unique = [...new Set(linked)];
      const photos = entry.data.images.map((ref) => ({ image: resolveImage(ref), cutout: resolveCutout(ref) })).filter((x) => x.image);
      return {
        id: entry.id,
        title: entry.data.title,
        price: entry.data.price,
        category: slug(entry.data.category) || 'korvakorut',
        status: entry.data.status,
        featured: entry.data.featured,
        date: entry.data.date,
        stoneIds: unique.map((s) => s.id),
        stones: unique,
        images: photos.map((x) => x.image!),
        shots: photos.map((x) => ({ image: x.cutout ?? x.image!, cut: Boolean(x.cutout) })),
        paymentLink: /^https:\/\//.test(entry.data.paymentLink.trim()) ? entry.data.paymentLink.trim() : '',
        path: `/korut/${entry.id}/`,
        entry,
      };
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime() || a.title.localeCompare(b.title, 'fi'));

  for (const p of products) {
    if (p.status === 'sold') continue;
    for (const s of p.stones) s.count += 1;
  }
  return { products, stones };
}

export function getCatalog() {
  cache ??= load();
  return cache;
}

/** Saatavilla olevat ensin, myydyt viimeisenä. */
export function availableFirst(products: Product[]): Product[] {
  const rank = { available: 0, reserved: 1, sold: 2 } as const;
  return [...products].sort((a, b) => rank[a.status] - rank[b.status]);
}

export function related(product: Product, all: Product[], limit = 4): Product[] {
  const scored = all
    .filter((p) => p.id !== product.id && p.status !== 'sold')
    .map((p) => ({
      p,
      score: p.stoneIds.filter((s) => product.stoneIds.includes(s)).length * 2 + (p.category === product.category ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score || b.p.date.getTime() - a.p.date.getTime());
  return scored.slice(0, limit).map((x) => x.p);
}
