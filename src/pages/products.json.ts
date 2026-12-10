import type { APIRoute } from 'astro';
import { getCatalog } from '../lib/catalog';
import { thumbUrl } from '../lib/images';
import { url } from '../lib/site';

// Ostoskori tarkistaa tästä tiedostosta, että korit ovat yhä myynnissä ja hinnat ajan tasalla.
export const GET: APIRoute = async () => {
  const { products } = await getCatalog();
  const items = await Promise.all(
    products.map(async (p) => ({
      id: p.id,
      title: p.title,
      price: p.price,
      status: p.status,
      image: await thumbUrl(p.shots[0]?.image),
      url: url(p.path),
    })),
  );
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
