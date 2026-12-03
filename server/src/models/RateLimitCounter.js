import mongoose from 'mongoose';

/**
 * One rate-limit counter: `hits` inside the window that ends at `resetAt`.
 * Kept in MongoDB (not in memory) so every server instance shares it — see services/rateLimitStore.js.
 */
const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    hits: { type: Number, required: true },
    resetAt: { type: Date, required: true },
  },
  { versionKey: false },
);

counterSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 }); // finished windows disappear by themselves

export const RateLimitCounter = mongoose.model('RateLimitCounter', counterSchema, 'rate_limits');
