// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// GitHub Pages kertoo osoitteen ja alipolun buildin aikana (ks. .github/workflows/deploy.yml).
// Paikallisesti käytetään samoja oletuksia kuin julkaistulla sivulla.
const site = process.env.SITE_URL || 'https://lauwri.github.io';
const base = process.env.BASE_PATH ?? '/korukauppa';

export default defineConfig({
  site,
  base: base || '/',
  trailingSlash: 'always',
  compressHTML: true,
  integrations: [sitemap()],
  image: {
    // Sallitaan isotkin puhelinkuvat
    service: { entrypoint: 'astro/assets/services/sharp', config: { limitInputPixels: false } },
  },
  devToolbar: { enabled: false },
});
