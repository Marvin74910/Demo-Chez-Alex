import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { siteUrl } from './src/data/siteData.mjs';

export default defineConfig({
  site: siteUrl,
  trailingSlash: 'always',
  integrations: [
    sitemap({
      // L'espace pro est exclu du sitemap
      filter: (page) => !page.includes('/espace-pro'),
    }),
  ],
});
