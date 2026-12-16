import mongoose from 'mongoose';
import { BATCH_STAGE, BATCH_STAGE_LIST, GSH, SHIPPING_METHOD_LIST } from '@3allmoda/shared';

const { ObjectId } = mongoose.Schema.Types;

/** A secret sealed by core/secrets.js (AES-256-GCM): never readable from the database alone. */
const sealedSchema = new mongoose.Schema(
  {
    iv: { type: String, required: true, maxlength: 64 },
    tag: { type: String, required: true, maxlength: 64 },
    data: { type: String, required: true, maxlength: 256 },
  },
  { _id: false },
);

/**
 * One SHEIN order number of the GSH: what it cost in riyals and the gift card it was paid with — the card sealed,
 * beside its last 4 characters (`cardHint`, what the dashboard shows) and a keyed fingerprint (`cardLookup`: a GSH
 * found by its card without reading any). Its `_id` keeps the card with the row when the number is corrected.
 */
const purchaseSchema = new mongoose.Schema({
  number: { type: String, required: true, maxlength: GSH.numberMaxLength },
  amountSar: { type: Number, min: 0, max: GSH.maxPurchaseSar },
  card: { type: sealedSchema, default: undefined },
  cardHint: { type: String, maxlength: 8 },
  cardLookup: { type: String, maxlength: 64 },
});

/** A forwarder's tracking number of the bag, who added it, and who corrected it last. */
const trackingSchema = new mongoose.Schema({
  number: { type: String, required: true, maxlength: GSH.trackingMaxLength },
  note: { type: String, maxlength: GSH.maxTrackingNoteLength },
  by: { type: ObjectId, ref: 'Admin' },
  at: { type: Date, default: Date.now },
  editedBy: { type: ObjectId, ref: 'Admin' },
  editedAt: Date,
});

/**
 * A GSH: one order placed on SHEIN for several customers' orders, then one bag on its way here (see shared
 * batches.js). Its orders point to it (Order.batch) — `ordersCount` is kept beside them; its pieces are counted from
 * them (their products, from the pricing) whenever it is read.
 */
const batchSchema = new mongoose.Schema(
  {
    /**
     * Its SHEIN order numbers, each with its riyals and gift card — SHEIN sometimes splits one purchase into several.
     * `numbers` (normalized: upper case, no spaces) is always written with them, in the same order: each number
     * belongs to one GSH only, and a GSH is found by any of them. `number` is the first one: the GSH's main number.
     */
    purchases: {
      type: [purchaseSchema],
      default: undefined,
      validate: { validator: (rows) => rows.length >= 1 && rows.length <= GSH.maxNumbers, message: 'Invalid purchases' },
    },
    numbers: {
      type: [{ type: String, maxlength: GSH.numberMaxLength }],
      validate: { validator: (numbers) => numbers.length >= 1 && numbers.length <= GSH.maxNumbers, message: 'Invalid numbers' },
    },
    number: { type: String, required: true, unique: true, maxlength: GSH.numberMaxLength },
    stage: { type: String, enum: BATCH_STAGE_LIST, default: BATCH_STAGE.ORDERED },
    shippingMethod: { type: String, enum: SHIPPING_METHOD_LIST },
    note: { type: String, maxlength: GSH.maxNoteLength },
    ordersCount: { type: Number, default: 0, min: 0 },
    /** Its details' version: each save of the form adds one, and a form opened before it can't overwrite it. */
    rev: { type: Number, default: 0, min: 0 },
    createdBy: { type: ObjectId, ref: 'Admin', required: true },
    updatedBy: { type: ObjectId, ref: 'Admin' },
    trackings: {
      type: [trackingSchema],
      default: undefined,
      validate: { validator: (rows) => rows.length <= GSH.maxTrackings, message: 'Too many tracking numbers' },
    },
    /** Reached Saudi Arabia (after its tracking number), then our warehouse. */
    saudiAt: Date,
    saudiBy: { type: ObjectId, ref: 'Admin' },
    arrivedAt: Date,
    arrivedBy: { type: ObjectId, ref: 'Admin' },
  },
  { timestamps: true },
);

// lists are paged by (createdAt, _id) — see cursorPage
batchSchema.index({ createdAt: -1, _id: -1 });
batchSchema.index({ stage: 1, createdAt: -1, _id: -1 });
batchSchema.index({ 'trackings.number': 1 }, { partialFilterExpression: { 'trackings.number': { $exists: true } } });
batchSchema.index({ 'purchases.cardLookup': 1 }, { partialFilterExpression: { 'purchases.cardLookup': { $exists: true } } });
// one SHEIN order number, one GSH (and finding a GSH by any of its numbers)
batchSchema.index({ numbers: 1 }, { unique: true, partialFilterExpression: { numbers: { $exists: true } } });

export const Batch = mongoose.model('Batch', batchSchema);
