import mongoose from 'mongoose';

/**
 * Readings of SHEIN products (services/shein), one per product — they are jobs, so a slow answer never holds a
 * request:
 *   pending — being read now (whoever pastes the same product joins it) · ready — the answer, kept 12 hours ·
 *   failed — why it failed, kept a moment so the page waiting for it can say so.
 * Prices only, in riyals: pounds are worked out at the current rate each time. Every document disappears by itself at `expiresAt`.
 */
/** A product's name and main photo from its share page, shown while SHEIN is read (services/shein/shareLinks.js). */
const previewSchema = new mongoose.Schema({ name: String, image: String }, { _id: false });

const sheinCacheSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // product:SA:<goods_id>
    kind: { type: String, enum: ['product'] },
    status: { type: String, enum: ['pending', 'ready', 'failed'], required: true },
    data: { type: mongoose.Schema.Types.Mixed },
    error: { status: Number, code: String, message: String },
    preview: { type: previewSchema, default: undefined },
    startedAt: { type: Date },
    fetchedAt: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false, minimize: false },
);

sheinCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SheinCache = mongoose.model('SheinCache', sheinCacheSchema, 'shein_cache');
