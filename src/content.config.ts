import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * Sisältö tulee sisällönhallinnasta (Pages CMS), joten kentät luetaan sallivasti:
 * tyhjä tai puuttuva kenttä ei saa kaataa sivuston julkaisua.
 */
const text = z.preprocess((v) => (v == null ? '' : String(v)), z.string());
const list = z.preprocess(
  (v) => (Array.isArray(v) ? v.filter((x) => x != null && x !== '').map(String) : v ? [String(v)] : []),
  z.array(z.string()),
);
const money = z.preprocess((v) => {
  if (typeof v === 'string') return Number(v.replace(',', '.').replace(/[^0-9.]/g, ''));
  return v == null ? 0 : v;
}, z.number().nonnegative().catch(0));
const bool = z.preprocess((v) => v === true || v === 'true', z.boolean());
const date = z.preprocess((v) => (v == null || v === '' ? new Date() : v), z.coerce.date().catch(() => new Date()));
const number = z.preprocess((v) => (v == null || v === '' ? 999 : Number(v)), z.number().catch(999));

const products = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/products' }),
  schema: z.object({
    title: text,
    price: money,
    category: z.preprocess((v) => (v ? String(v) : 'korvakorut'), z.string()),
    stones: list,
    status: z.enum(['available', 'reserved', 'sold']).catch('available'),
    featured: bool,
    date,
    images: list,
    paymentLink: text,
    toriId: text,
  }),
});

const stones = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/stones' }),
  schema: z.object({
    name: text,
    color: z.preprocess((v) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v.trim()) ? v.trim() : '#b9a88c'), z.string()),
    summary: text,
    order: number,
  }),
});

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: text,
    date,
    excerpt: text,
    cover: text,
    draft: bool,
  }),
});

const pages = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/pages' }),
  schema: z.object({
    title: text,
    heading: text,
    lead: text,
    image: text,
  }),
});

export const collections = { products, stones, blog, pages };
