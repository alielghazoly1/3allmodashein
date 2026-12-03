import { RateLimitCounter } from '../models/RateLimitCounter.js';

/**
 * Rate-limit counters shared by every server instance.
 *
 * On Vercel each request can land on a different, short-lived instance: counters kept in memory
 * would keep resetting and an attacker could simply spread requests around. Here one tiny MongoDB
 * document per key counts the hits of the current window (atomically — parallel requests can't
 * slip through), and the TTL index removes it when the window ends.
 */
const collection = () => RateLimitCounter.collection;

/** Adds one hit to `key`; a new window of `windowMs` starts when the previous one has ended. */
async function hit(key, windowMs) {
  const now = new Date();
  const active = { $gt: ['$resetAt', now] };
  const counter = await collection().findOneAndUpdate(
    { _id: key },
    [
      {
        $set: {
          hits: { $cond: [active, { $add: ['$hits', 1] }, 1] },
          resetAt: { $cond: [active, '$resetAt', new Date(now.getTime() + windowMs)] },
        },
      },
    ],
    { upsert: true, returnDocument: 'after' },
  );
  return { totalHits: counter.hits, resetTime: counter.resetAt };
}

/** Hits counted for `key` in its current window, or undefined. */
async function get(key) {
  const counter = await collection().findOne({ _id: key, resetAt: { $gt: new Date() } });
  return counter ? { totalHits: counter.hits, resetTime: counter.resetAt } : undefined;
}

async function decrement(key) {
  await collection().updateOne({ _id: key, hits: { $gt: 0 }, resetAt: { $gt: new Date() } }, { $inc: { hits: -1 } });
}

async function reset(key) {
  await collection().deleteOne({ _id: key });
}

export const counters = Object.freeze({ hit, get, decrement, reset });

/** The same counters as an express-rate-limit store: rateLimit({ store: new MongoStore('register:') }). */
export class MongoStore {
  localKeys = false;

  constructor(prefix) {
    this.prefix = prefix;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  get(key) {
    return counters.get(this.prefix + key);
  }

  increment(key) {
    return counters.hit(this.prefix + key, this.windowMs);
  }

  decrement(key) {
    return counters.decrement(this.prefix + key);
  }

  resetKey(key) {
    return counters.reset(this.prefix + key);
  }
}
