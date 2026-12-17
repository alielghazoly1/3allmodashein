import mongoose from 'mongoose';
import { logger } from '../config/logger.js';
import pricedStage from './2026-12-17-priced-stage.js';
import gshPurchases from './2026-12-17-gsh-purchases.js';
import resolvedShortages from './2026-12-17-resolved-shortages.js';

/**
 * Data changes a new version of the code needs, in order. Each one runs once per database and is recorded in the
 * «migrations» collection ({ _id, startedAt, doneAt, result }). Every migration is idempotent on its own as well:
 * running it again changes nothing.
 *
 * Several serverless instances may start at the same moment: inserting the migration's record is the lock — only the
 * instance that inserted it runs it. A run that died half-way (its instance stopped) is taken over after STALE_MS.
 * A migration that fails is logged and tried again at the next start; it never stops the API.
 */
export const MIGRATIONS = Object.freeze([pricedStage, gshPurchases, resolvedShortages]);

const STALE_MS = 10 * 60_000;

async function claim(collection, id) {
  try {
    await collection.insertOne({ _id: id, startedAt: new Date() });
    return true;
  } catch (err) {
    if (err?.code !== 11000) throw err;
    const taken = await collection.updateOne(
      { _id: id, doneAt: { $exists: false }, startedAt: { $lt: new Date(Date.now() - STALE_MS) } },
      { $set: { startedAt: new Date() } },
    );
    return taken.modifiedCount > 0;
  }
}

/** Runs the migrations this database has not had yet. → the ids it ran now. */
export async function runMigrations({ connection = mongoose.connection, migrations = MIGRATIONS } = {}) {
  const collection = connection.db.collection('migrations');
  const done = new Set((await collection.find({ doneAt: { $exists: true } }, { projection: { _id: 1 } }).toArray()).map((entry) => entry._id));
  const ran = [];

  for (const migration of migrations) {
    if (done.has(migration.id)) continue;
    if (!(await claim(collection, migration.id))) continue; // another instance is on it
    try {
      const result = await migration.up();
      await collection.updateOne({ _id: migration.id }, { $set: { doneAt: new Date(), result: result ?? null } });
      logger.info({ migration: migration.id, result }, 'Migration done');
      ran.push(migration.id);
    } catch (err) {
      await collection.deleteOne({ _id: migration.id, doneAt: { $exists: false } });
      logger.error({ err, migration: migration.id }, 'Migration failed — it runs again at the next start');
    }
  }
  return ran;
}
