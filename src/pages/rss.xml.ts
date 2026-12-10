import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { settings, url } from '../lib/site';

export const GET: APIRoute = async (context) => {
  const posts = (await getCollection('blog', ({ data }) => !data.draft)).sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
  return rss({
    title: `${settings.name} – blogi`,
    description: settings.description,
    site: new URL(url('/'), context.site).toString(),
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.excerpt,
      pubDate: post.data.date,
      link: url(`/blogi/${post.id}/`),
    })),
    customData: '<language>fi</language>',
  });
};
