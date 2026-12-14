import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./tests/globalSetup.js'],
    setupFiles: ['./tests/setup.js'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 300_000,
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      MONGODB_URI: 'mongodb://127.0.0.1:1/replaced-by-global-setup',
      JWT_CUSTOMER_SECRET: 'test-customer-secret-0123456789-abcdefghijklmnop',
      JWT_ADMIN_SECRET: 'test-admin-secret-9876543210-qrstuvwxyzabcdefgh',
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: '000000000000000',
      CLOUDINARY_API_SECRET: 'test-cloudinary-secret',
      TRUST_GEO_HEADERS: 'true', // tests send Vercel's city / country headers themselves
      SHEIN_API_KEY: 'test-shein-key-0123456789', // «تسعير شي إن»: the provider is faked (tests/shein.test.js)
    },
  },
});
