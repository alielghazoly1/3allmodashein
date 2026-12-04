import mongoose from 'mongoose';
import { PRESENCE, SOURCE_EVIDENCE_LIST, TRAFFIC_CHANNELS } from '@3allmoda/shared';
import { deviceSchema } from './Session.js';

const { ObjectId } = mongoose.Schema.Types;

/**
 * One visit of a signed-in customer: from opening the site until they leave it for PRESENCE.newVisitAfterMs.
 * Written once when it starts; `lastActiveAt` then moves forward with the page's beats (services/presence.js).
 * Kept PRESENCE.historyDays — the customer's total number of visits stays on the customer.
 */
const visitSchema = new mongoose.Schema(
  {
    customer: { type: ObjectId, ref: 'Customer', required: true },
    session: { type: ObjectId },
    startedAt: { type: Date, required: true },
    lastActiveAt: { type: Date, required: true },

    /* where this visit came from */
    channel: { type: String, enum: TRAFFIC_CHANNELS, required: true },
    via: { type: String, enum: SOURCE_EVIDENCE_LIST },
    label: { type: String, maxlength: 60 },
    medium: { type: String, maxlength: 60 },
    campaign: { type: String, maxlength: 80 },
    referrer: { type: String, maxlength: 120 },
    landing: { type: String, maxlength: 200 },

    /* the device and the (approximate) place */
    device: { type: deviceSchema, default: undefined },
    city: { type: String, maxlength: 60 },
    region: { type: String, maxlength: 3 },
    country: { type: String, maxlength: 2 },
  },
  { versionKey: false },
);

visitSchema.index({ customer: 1, startedAt: -1, _id: -1 }); // a customer's visits, newest first (cursorPage)
visitSchema.index({ startedAt: 1 }, { expireAfterSeconds: PRESENCE.historyDays * 24 * 60 * 60 }); // old visits delete themselves

export const Visit = mongoose.model('Visit', visitSchema);
