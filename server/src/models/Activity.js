import mongoose from 'mongoose';
import { ACTIVITY_LIST } from '@3allmoda/shared';

const { ObjectId } = mongoose.Schema.Types;

/** "Who did what, when" — one row per action a team member takes. */
const activitySchema = new mongoose.Schema(
  {
    actor: { type: ObjectId, ref: 'Admin', required: true },
    action: { type: String, enum: ACTIVITY_LIST, required: true },
    order: { type: ObjectId, ref: 'Order' },
    customer: { type: ObjectId, ref: 'Customer' },
    ticket: { type: ObjectId, ref: 'SupportTicket' },
    member: { type: ObjectId, ref: 'Admin' },
    batch: { type: ObjectId, ref: 'Batch' },
    /** Small facts worth showing: amounts, reason, number of photos, changed fields… */
    details: { type: mongoose.Schema.Types.Mixed },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

// lists are paged by (at, _id) — see cursorPage
activitySchema.index({ at: -1, _id: -1 });
activitySchema.index({ actor: 1, at: -1, _id: -1 }); // one member's work (team page, "today" stats)
activitySchema.index({ order: 1, at: -1 });
activitySchema.index({ customer: 1, at: -1 });
activitySchema.index({ batch: 1, at: -1 }, { partialFilterExpression: { batch: { $exists: true } } });

export const Activity = mongoose.model('Activity', activitySchema);
