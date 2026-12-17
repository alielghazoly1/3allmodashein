/**
 * Isolated backend for the end-to-end tests:
 * the real API on :5055 + an in-memory MongoDB + fake image storage (:5056) + seeded team accounts.
 * Nothing here touches your real database or Cloudinary.
 */
import { createServer } from 'node:http';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FAKE_STORAGE = new URL('./fake-storage.mjs', import.meta.url).href;
const SERVER = (path) => pathToFileURL(fileURLToPath(new URL(`../server/src/${path}`, import.meta.url))).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    const result = nextResolve(specifier, context);
    if (result.url.endsWith('/server/src/services/storage.js')) return { url: FAKE_STORAGE, shortCircuit: true };
    return result;
  },
});

const { MongoMemoryServer } = await import('mongodb-memory-server');
const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } }); // the 10 s default is tight while Windows Defender scans mongod

Object.assign(process.env, {
  NODE_ENV: 'test', // never reads server/.env, quiet logs, no rate limits
  LOG_LEVEL: 'silent',
  PORT: '5055',
  MONGODB_URI: mongod.getUri('e2e'),
  JWT_CUSTOMER_SECRET: 'e2e-customer-secret-0123456789-abcdefghijklmnopqr',
  JWT_ADMIN_SECRET: 'e2e-admin-secret-0123456789-stuvwxyzabcdefghijklm',
  CORS_ORIGINS: 'http://localhost:6173,http://localhost:6174',
  SUPPORT_WHATSAPP: '01000000000',
  TRUST_GEO_HEADERS: 'true', // the tracking scenario sends the city / country headers Vercel's edge adds
});

const { connectDB } = await import(SERVER('config/db.js'));
const { createApp } = await import(SERVER('app.js'));
const { Admin } = await import(SERVER('models/Admin.js'));
const { hashPassword } = await import(SERVER('core/password.js'));

await connectDB();
const passwordHash = await hashPassword('Admin12345');
await Admin.create([
  { name: 'Yasmine Owner', username: 'owner', roles: ['owner'], passwordHash },
  { name: 'Mariam Accountant', username: 'accountant', roles: ['accountant'], passwordHash },
  { name: 'Omar Sorter', username: 'sorter', roles: ['warehouse'], passwordHash },
  { name: 'Hassan Shipping', username: 'shipper', roles: ['shipping'], passwordHash },
  { name: 'Salma Pricing', username: 'pricer', roles: ['splitter'], passwordHash },
  { name: 'Abdelrahman Purchasing', username: 'purchaser', roles: ['purchasing'], passwordHash },
  { name: 'Mohamed Tracking', username: 'tracker', roles: ['tracking'], passwordHash },
  { name: 'Khaled Saudi', username: 'saudi', roles: ['saudi'], passwordHash },
  { name: 'Dina Editor', username: 'editor', roles: ['editor'], passwordHash },
  { name: 'Nour Support', username: 'support', roles: ['support'], passwordHash },
]);

createApp().listen(5055, () => console.log('E2E API ready on :5055'));

const storage = (globalThis.__e2eStorage ??= { files: new Map(), failNext: false, counter: 0, uploads: { state: 'ok', detail: '' } });
createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'POST' && url.pathname === '/__fail-next') {
    storage.failNext = true;
    return res.writeHead(204).end();
  }
  if (req.method === 'POST' && url.pathname === '/__uploads') {
    storage.uploads = { state: url.searchParams.get('state') ?? 'ok', detail: url.searchParams.get('detail') ?? '' };
    return res.writeHead(204).end();
  }
  const file = storage.files.get(decodeURIComponent(req.url.slice(1)));
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': file.type, 'Access-Control-Allow-Origin': '*' }).end(file.buffer);
}).listen(5056);

const stop = async () => {
  await mongod.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
