import mongoose from 'mongoose';
import { Batch } from '../models/Batch.js';

const { ObjectId } = mongoose.Types;

/**
 * A GSH now keeps each SHEIN number as a row of its own (with its riyals and gift card, written from now on) and
 * several tracking numbers: GSH made before get a row for each of their numbers, and their one tracking number becomes
 * the first of the list (who added it and when kept). The old account in pounds (paid / remaining) and the typed
 * pieces are left as they were in the database, no longer read — nothing is lost.
 * Each GSH is changed only if it still has the old shape: running it again changes nothing.
 */
export default {
  id: '2026-12-17-gsh-purchases',
  async up() {
    const collection = Batch.collection;
    const old = await collection
      .find({ $or: [{ purchases: { $exists: false } }, { tracking: { $exists: true } }] }, { projection: { number: 1, numbers: 1, purchases: 1, tracking: 1, trackings: 1 } })
      .toArray();

    const writes = old.map((batch) => {
      const numbers = batch.numbers?.length ? batch.numbers : [batch.number];
      const set = {};
      if (!batch.purchases) set.purchases = numbers.map((number) => ({ _id: new ObjectId(), number }));
      if (batch.tracking?.number && !batch.trackings?.length) set.trackings = [{ _id: new ObjectId(), ...batch.tracking }];
      return {
        updateOne: {
          filter: { _id: batch._id },
          update: { ...(Object.keys(set).length && { $set: set }), ...(batch.tracking && { $unset: { tracking: 1 } }) },
        },
      };
    });
    const result = writes.length ? await collection.bulkWrite(writes, { ordered: false }) : { modifiedCount: 0 };

    // the index of the one tracking number of before (models/Batch.js indexes the list now)
    await collection.dropIndex('tracking.number_1').catch(() => {});
    return { batches: result.modifiedCount };
  },
};
