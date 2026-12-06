import mongoose from 'mongoose';
import { BATCH_STAGE, BATCH_STAGE_LIST, GSH, SHIPPING_METHOD_LIST } from '@3allmoda/shared';

const { ObjectId } = mongoose.Schema.Types;

/** The forwarder's tracking number of the bag, and who added it. */
const trackingSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, maxlength: GSH.trackingMaxLength },
    note: { type: String, maxlength: GSH.maxTrackingNoteLength },
    by: { type: ObjectId, ref: 'Admin' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

/**
 * A GSH: one order placed on SHEIN for several customers' orders, then one bag on its way here (see shared
 * batches.js). Its orders point to it (Order.batch) — `ordersCount` is kept beside them for the lists.
 */
const batchSchema = new mongoose.Schema(
  {
    /**
     * The SHEIN order numbers (normalized: upper case, no spaces) — SHEIN sometimes splits one purchase into several.
     * Each number belongs to one GSH only. `number` is the first one: the GSH's main number (lists, links, logs).
     */
    numbers: {
      type: [{ type: String, maxlength: GSH.numberMaxLength }],
      validate: { validator: (numbers) => numbers.length >= 1 && numbers.length <= GSH.maxNumbers, message: 'Invalid numbers' },
    },
    number: { type: String, required: true, unique: true, maxlength: GSH.numberMaxLength },
    stage: { type: String, enum: BATCH_STAGE_LIST, default: BATCH_STAGE.ORDERED },
    shippingMethod: { type: String, enum: SHIPPING_METHOD_LIST },
    note: { type: String, maxlength: GSH.maxNoteLength },
    pieces: { type: Number, min: 0, max: GSH.maxPieces },
    /** Its account: paid so far / still to pay (EGP, optional). */
    amountPaid: { type: Number, min: 0 },
    amountRemaining: { type: Number, min: 0 },
    ordersCount: { type: Number, default: 0, min: 0 },
    createdBy: { type: ObjectId, ref: 'Admin', required: true },
    updatedBy: { type: ObjectId, ref: 'Admin' },
    tracking: { type: trackingSchema, default: undefined },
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
batchSchema.index({ 'tracking.number': 1 }, { partialFilterExpression: { 'tracking.number': { $exists: true } } });
// one SHEIN order number, one GSH (and finding a GSH by any of its numbers)
batchSchema.index({ numbers: 1 }, { unique: true, partialFilterExpression: { numbers: { $exists: true } } });

export const Batch = mongoose.model('Batch', batchSchema);
