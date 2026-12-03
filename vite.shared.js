import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const vendor = (name, packages) => ({
  name,
  test: new RegExp(`[\\\\/]node_modules[\\\\/](${packages.join('|')})[\\\\/]`),
});

/**
 * Vite setup shared by the customer app and the admin dashboard.
 *   base — the path the app is served from ("/" locally; the dashboard is "/admin/" on Vercel — set BASE_PATH)
 */
export function createAppConfig({ port, extraVendors = [], base = '/' }) {
  // full site address for link previews (og:image must be absolute): set VITE_SITE_URL, or on Vercel the
  // production domain is used automatically (it follows a custom domain once one is added)
  process.env.VITE_SITE_URL = (
    process.env.VITE_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : `http://localhost:${port}`)
  ).replace(/\/$/, '');

  return defineConfig({
    base,
    plugins: [react(), tailwindcss()],
    resolve: {
      // one copy of these libraries even though @3allmoda/ui also imports them
      dedupe: ['react', 'react-dom', 'react-router', 'react-redux', '@reduxjs/toolkit'],
    },
    server: {
      port,
      strictPort: true,
      // the API runs on :5000 — proxying keeps cookies first-party and avoids CORS in development
      proxy: { '/api': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:5000', changeOrigin: true } },
    },
    preview: { port: port + 1000 },
    build: {
      chunkSizeWarningLimit: 600,
      rolldownOptions: {
        output: {
          // long-lived vendor chunks → better browser caching between deployments
          codeSplitting: {
            groups: [
              vendor('react', ['react', 'react-dom', 'scheduler']),
              vendor('router', ['react-router', 'cookie', 'set-cookie-parser']),
              vendor('state', ['@reduxjs', 'redux', 'react-redux', 'reselect', 'immer', 'redux-thunk', 'use-sync-external-store']),
              vendor('forms', ['react-hook-form', '@hookform', 'zod']),
              ...extraVendors.map(([name, packages]) => vendor(name, packages)),
            ],
          },
        },
      },
    },
  });
}
