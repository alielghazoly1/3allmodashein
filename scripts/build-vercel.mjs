/**
 * Vercel build: the customer site and the team dashboard in one folder, served by one deployment.
 *   /          → apps/client (customers)
 *   /admin/    → apps/admin  (team dashboard, built with base "/admin/")
 *   /api/*     → api/index.js (the Express API as a serverless function)
 * Run by Vercel ("buildCommand" in vercel.json). Locally: node scripts/build-vercel.mjs
 */
import { execSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';

const OUT = 'dist';

function run(command, env = {}) {
  console.log(`\n▶ ${command}`);
  execSync(command, { stdio: 'inherit', env: { ...process.env, ...env } });
}

rmSync(OUT, { recursive: true, force: true });

run('npm run build -w apps/client');
run('npm run build -w apps/admin', { BASE_PATH: '/admin/' });

cpSync('apps/client/dist', OUT, { recursive: true });
cpSync('apps/admin/dist', `${OUT}/admin`, { recursive: true });

for (const file of [`${OUT}/index.html`, `${OUT}/admin/index.html`]) {
  if (!existsSync(file)) throw new Error(`Build output is missing ${file}`);
}
console.log(`\n✓ ${OUT}/ ready — customers at /, team dashboard at /admin/`);
