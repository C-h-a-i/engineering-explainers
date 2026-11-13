import { defineConfig } from 'astro/config';

// Set `site` to the public address once the host is chosen, and `base` if the
// site lives in a sub-folder (for example '/math-explainers' on GitHub Pages).
export default defineConfig({
  trailingSlash: 'always',
  // The colleges list is the home page now; the old address still works.
  redirects: { '/colleges': '/' },
  devToolbar: { enabled: false },
  server: { port: 4321 },
});
