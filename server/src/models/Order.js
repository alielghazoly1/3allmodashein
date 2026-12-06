import mongoose from 'mongoose';
import { ORDER_LIMITS, ORDER_STATUS, ORDER_STATUS_LIST } from '@3allmoda/shared';

const { ObjectId } = mongoose.Schema.Types;

/** A private Cloudinary image (only reachable through signed URLs). */
const imageSchema = new mongoose.Schema(
  {
    publicId: { type: String, required: true },
    version: Number,
    format: String,
    width: Number,
    height: Number,
    bytes: Number,
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: { type: ObjectId, ref: 'Admin' },
  },
  { _id: false },
);

/** One row of the tracking history. `by` is empty when the customer did the action. */
const timelineEntrySchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUS_LIST, required: true },
    note: { type: String, maxlength: 500 },
    by: { type: ObjectId, ref: 'Admin' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

/** One product found inside a bag link (team only — the customer never sees the split). */
const splitProductSchema = new mongoose.Schema(
  {
    link: { type: String, required: true, maxlength: 2048 },
    qty: { type: Number, min: 1, max: ORDER_LIMITS.maxSplitQty, default: 1 },
    note: { type: String, maxlength: ORDER_LIMITS.maxSplitNoteLength },
  },
  { _id: false },
);

/**
 * A customer link (usually a shared SHEIN bag) broken down by the payment reviewer into the products inside it.
 * The customer's own links in `links` are never changed.
 */
const linkSplitSchema = new mongoose.Schema(
  {
    source: { type: String, required: true },
    products: {
      type: [splitProductSchema],
      validate: {
        validator: (products) => products.length >= 1 && products.length <= ORDER_LIMITS.maxSplitProducts,
        message: 'Invalid number of products',
      },
    },
    by: { type: ObjectId, ref: 'Admin' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

/** A photo or the voice note the customer sent with the order (private Cloudinary asset, like the receipt). */
const attachmentSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['image', 'audio'], required: true },
    publicId: { type: String, required: true },
    version: Number,
    format: String,
    width: Number,
    height: Number,
    bytes: Number,
    /** Voice note: seconds, and the shape drawn while it was recorded (bars 0–100). */
    duration: Number,
    waveform: { type: [Number], default: undefined },
  },
  { _id: false },
);

/**
 * What the customer asked for, as they wrote it: one text (the bag / product links and, under them, what they want),
 * photos and a voice note. Orders sent before this existed have `links` + `note` only.
 */
const requestSchema = new mongoose.Schema(
  {
    text: { type: String, maxlength: ORDER_LIMITS.maxDetailsLength },
    attachments: {
      type: [attachmentSchema],
      default: [],
      validate: {
        validator: (items) =>
          items.filter((item) => item.kind === 'image').length <= ORDER_LIMITS.maxRequestImages && items.filter((item) => item.kind === 'audio').length <= 1,
        message: 'Too many attachments',
      },
    },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    customer: { type: ObjectId, ref: 'Customer', required: true },
    /**
     * The SHEIN links of the order — found in what the customer wrote (request.text), or typed one by one on the page
     * before it. What the team opens, splits into products and buys. May be empty: photos or a voice note instead.
     */
    links: {
      type: [String],
      validate: {
        validator: (links) => links.length <= ORDER_LIMITS.maxLinks,
        message: 'Invalid number of links',
      },
    },
    request: { type: requestSchema, default: undefined },
    /** Notes of an order sent before the free text box (new orders write everything in request.text). */
    note: { type: String, maxlength: ORDER_LIMITS.maxNoteLength },
    /** Made by the customer's page for this order: sending it again returns this order instead of a second one. */
    draftId: { type: String, maxlength: 64 },
    receipt: { type: imageSchema, required: true },
    /** Older receipts, kept when the customer re-uploads after a rejection. */
    previousReceipts: { type: [imageSchema], default: [] },
    status: { type: String, enum: ORDER_STATUS_LIST, default: ORDER_STATUS.PENDING },
    payment: {
      receivedAmount: { type: Number, min: 0 },
      orderCost: { type: Number, min: 0 },
      verifiedAt: Date,
      verifiedBy: { type: ObjectId, ref: 'Admin' },
      rejectionReason: { type: String, maxlength: 300 },
    },
    /** Bag links split into their products by the payment reviewer (one entry per split link). */
    linkSplits: { type: [linkSplitSchema], default: [] },
    /** Photos taken by the sorting team to reassure the customer. */
    photos: { type: [imageSchema], default: [] },
    timeline: { type: [timelineEntrySchema], default: [] },
  },
  { timestamps: true },
);

orderSchema.index({ customer: 1, createdAt: -1, _id: -1 }); // "my orders", paged by (createdAt, _id)
// the same draft sent twice (double tap, retry after a lost answer) can never make two orders
orderSchema.index({ customer: 1, draftId: 1 }, { unique: true, partialFilterExpression: { draftId: { $type: 'string' } } });
// `_id` closes every list index: lists are paged by (createdAt, _id) — see cursorPage
orderSchema.index({ status: 1, createdAt: -1, _id: -1 });
orderSchema.index({ createdAt: -1, _id: -1 });
// "orders this team member worked on"
orderSchema.index({ 'timeline.by': 1, createdAt: -1, _id: -1 });
orderSchema.index({ 'payment.verifiedAt': -1 });

export const Order = mongoose.model('Order', orderSchema);
