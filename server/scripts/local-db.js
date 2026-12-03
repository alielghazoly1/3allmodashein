/**
 * npm run db:local → a real MongoDB server for development, without installing
 * MongoDB yourself. Data is kept in server/.data/db between restarts.
 * (Production should use MongoDB Atlas or a managed MongoDB.)
 */
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';

const dbPath = fileURLToPath(new URL('../.data/db', import.meta.url));
mkdirSync(dbPath, { recursive: true });

const port = Number(process.env.LOCAL_DB_PORT ?? 27017);
const mongod = await MongoMemoryServer.create({ instance: { port, dbPath, storageEngine: 'wiredTiger' } });

console.log(`✔ Local MongoDB running at mongodb://127.0.0.1:${port}/  (data: server/.data/db)`);
console.log('  Keep this terminal open. Press Ctrl+C to stop.');

const stop = async () => {
  await mongod.stop({ doCleanup: false });
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
