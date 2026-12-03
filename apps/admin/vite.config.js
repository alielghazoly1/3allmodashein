import { createAppConfig } from '../../vite.shared.js';

export default createAppConfig({
  port: 5174,
  // on Vercel the dashboard lives next to the customer site, at /admin/ (see scripts/build-vercel.mjs)
  base: process.env.BASE_PATH || '/',
  extraVendors: [['charts', ['recharts', 'd3-[a-z-]+', 'victory-vendor', 'decimal.js-light', 'es-toolkit', 'eventemitter3']]],
});
