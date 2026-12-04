import mongoose from 'mongoose';
import { SUPPORT_LIMITS, SUPPORT_STATUS_LIST, SUPPORT_TOPIC_LIST } from '@3allmoda/shared';

const { ObjectId } = mongoose.Schema.Types;

/** A photo or a voice note attached to a message (private Cloudinary asset). */
const attachmentSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['image', 'audio'], required: true },
    publicId: { type: String, required: true },
    version: Number,
    format: String,
    width: Number,
    height: Number,
    bytes: Number,
    duration: Number,
    /** Voice notes: bar heights (0–100) drawn by the audio player. */
    waveform: { type: [Number], default: undefined },
  },
  { _id: false },
);

/**
 * author: customer | staff | system (automatic messages, e.g. the first auto-reply)
 * A message has text, attachments, or both.
 */
const messageSchema = new mongoose.Schema({
  author: { type: String, enum: ['customer', 'staff', 'system'], required: true },
  staff: { type: ObjectId, ref: 'Admin' },
  body: { type: String, maxlength: SUPPORT_LIMITS.maxMessageLength, default: '' },
  attachments: { type: [attachmentSchema], default: [] },
  at: { type: Date, default: Date.now },
});

/** A conversation between a customer and the team (optionally about one order). */
const ticketSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    customer: { type: ObjectId, ref: 'Customer', required: true },
    order: { type: ObjectId, ref: 'Order' },
    topic: { type: String, enum: SUPPORT_TOPIC_LIST, required: true },
    status: { type: String, enum: SUPPORT_STATUS_LIST, default: 'open' },
    messages: { type: [messageSchema], default: [] },
    lastMessageAt: { type: Date, default: Date.now },
    /** Since when the customer waits for the team (status open): their first message after the team's last reply. */
    waitingSince: { type: Date },
    /** Team replies the customer hasn't opened yet (badge in the customer app). */
    customerUnread: { type: Number, default: 0 },
  },
  { timestamps: true },
);

ticketSchema.index({ customer: 1, lastMessageAt: -1 });
ticketSchema.index({ status: 1, lastMessageAt: -1, _id: -1 }); // inbox tabs, paged by (lastMessageAt, _id)
ticketSchema.index({ lastMessageAt: -1, _id: -1 });
ticketSchema.index({ order: 1 });

export const SupportTicket = mongoose.model('SupportTicket', ticketSchema);
