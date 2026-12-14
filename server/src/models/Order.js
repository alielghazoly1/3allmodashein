import mongoose from 'mongoose';
import { ADDRESS_LIMITS, EG_GOVERNORATES, ORDER_LIMITS, ORDER_STATUS, ORDER_STATUS_LIST, SAR_RATE_LIMITS, SHORTAGE_LIMITS } from '@3allmoda/shared';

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

/** A photo of a product prepared by the team — with its own id, so the editor can keep, move or drop it. */
const productImageSchema = new mongoose.Schema({
  publicId: { type: String, required: true },
  version: Number,
  format: String,
  width: Number,
  height: Number,
  bytes: Number,
  uploadedAt: { type: Date, default: Date.now },
  uploadedBy: { type: ObjectId, ref: 'Admin' },
});

/**
 * One product of the order, as the team prepares what to buy (team only — the customer never sees it): a SHEIN link,
 * photos and/or a note (size, color…). Any of them can be left out (a product can be only a photo), never all three.
 */
const productSchema = new mongoose.Schema({
  link: { type: String, maxlength: 2048 },
  note: { type: String, maxlength: ORDER_LIMITS.maxProductNoteLength },
  qty: { type: Number, min: 1, max: ORDER_LIMITS.maxProductQty, default: 1 },
  images: {
    type: [productImageSchema],
    default: [],
    validate: { validator: (images) => images.length <= ORDER_LIMITS.maxProductImages, message: 'Too many photos' },
  },
  /**
   * The customer's photo this product was made from (its ref — services/requestImages.js): the team put the
   * product's link on it. Never copied nor deleted with the product: it stays the customer's.
   */
  photo: { type: String, maxlength: 32 },
  /** Who added the product, and when. */
  by: { type: ObjectId, ref: 'Admin' },
  at: { type: Date, default: Date.now },
});

/** Where the order goes: written by the customer with the order (orders sent before it existed have none). */
const addressSchema = new mongoose.Schema(
  {
    governorate: { type: String, enum: EG_GOVERNORATES, required: true },
    area: { type: String, required: true, maxlength: ADDRESS_LIMITS.areaMax },
    details: { type: String, required: true, maxlength: ADDRESS_LIMITS.detailsMax },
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
    /** Older way of tying a photo to a product link (still read): now the product made from the photo holds it. */
    link: { type: String, maxlength: 2048 },
    linkedBy: { type: ObjectId, ref: 'Admin' },
    linkedAt: Date,
  },
  { _id: false },
);

/**
 * «النواقص»: something missing from the order (team only — see packages/shared/src/shortages.js). `product` is one
 * of the order's products (its link is kept too, in case the product is taken off the list later); none: something
 * not in the list. Settled once someone writes how (`resolution`).
 */
const shortageSchema = new mongoose.Schema({
  product: { type: ObjectId },
  productLink: { type: String, maxlength: 2048 },
  what: { type: String, required: true, maxlength: SHORTAGE_LIMITS.maxWhatLength },
  qty: { type: Number, min: 1, max: SHORTAGE_LIMITS.maxQty, default: 1 },
  by: { type: ObjectId, ref: 'Admin', required: true },
  at: { type: Date, default: Date.now },
  resolution: { type: String, maxlength: SHORTAGE_LIMITS.maxResolutionLength },
  resolvedBy: { type: ObjectId, ref: 'Admin' },
  resolvedAt: Date,
});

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
    /** Where to ship it (governorate, markaz / city, the rest in detail) — required for every new order. */
    address: { type: addressSchema, default: undefined },
    /** The customer changed what they asked for / where to ship it after sending (the team sees when). */
    requestEditedAt: Date,
    addressEditedAt: Date,
    /** Made by the customer's page for this order: sending it again returns this order instead of a second one. */
    draftId: { type: String, maxlength: 64 },
    receipt: { type: imageSchema, required: true },
    /** Older receipts, kept when the customer re-uploads after a rejection. */
    previousReceipts: { type: [imageSchema], default: [] },
    status: { type: String, enum: ORDER_STATUS_LIST, default: ORDER_STATUS.PENDING },
    payment: {
      receivedAmount: { type: Number, min: 0 },
      /** The order's price on SHEIN, in Saudi riyals. */
      orderPriceSar: { type: Number, min: 0 },
      /**
       * One riyal in pounds for this order, written by the payment reviewer: with the price it gives the order's total,
       * the deposit's share and what is left to pay on delivery (shared/payment.js — only these three are stored).
       */
      sarRate: { type: Number, min: SAR_RATE_LIMITS.min, max: SAR_RATE_LIMITS.max },
      /** Written before the price in riyals replaced it (kept for those orders). */
      orderCost: { type: Number, min: 0 },
      verifiedAt: Date,
      verifiedBy: { type: ObjectId, ref: 'Admin' },
      rejectionReason: { type: String, maxlength: 300 },
    },
    /**
     * Bag links split into their products by the payment reviewer (one entry per split link) — before the product
     * list existed. Shown as the order's products until the list is first saved (which replaces them).
     */
    linkSplits: { type: [linkSplitSchema], default: [] },
    /** What to buy, prepared by the team (team only). `productsRev` grows with every save (see saveProducts). */
    products: {
      type: [productSchema],
      default: [],
      validate: {
        validator: (products) =>
          products.length <= ORDER_LIMITS.maxProducts &&
          products.reduce((sum, product) => sum + product.images.length, 0) <= ORDER_LIMITS.maxProductImagesTotal,
        message: 'Too many products',
      },
    },
    productsRev: { type: Number, default: 0 },
    productsBy: { type: ObjectId, ref: 'Admin' },
    productsAt: Date,
    /** The GSH it was bought in (status «ordered» and after). */
    batch: { type: ObjectId, ref: 'Batch' },
    /** Handed to the courier: the waybill photo (بوليصة الشحن) — the customer sees it once the order ships. */
    shipment: {
      waybill: { type: imageSchema, default: undefined },
      /** The shipping team's own reference (the courier's number) and note — team only. */
      reference: { type: String, maxlength: 100 },
      note: { type: String, maxlength: 300 },
      updatedBy: { type: ObjectId, ref: 'Admin' },
      updatedAt: Date,
    },
    /** Photos taken by the sorting team to reassure the customer. */
    photos: { type: [imageSchema], default: [] },
    /**
     * «تأكيد التقسيم»: the split was checked and is what to buy — its own step, apart from confirming the money (who,
     * when, and the version of the list confirmed: a later save shows «اتعدّل بعد التأكيد»).
     */
    split: {
      confirmedAt: Date,
      confirmedBy: { type: ObjectId, ref: 'Admin' },
      rev: Number,
    },
    /** «النواقص» (team only), and how many are still open — the orders list filters and marks on it. */
    shortages: {
      type: [shortageSchema],
      default: [],
      validate: { validator: (list) => list.length <= SHORTAGE_LIMITS.maxPerOrder, message: 'Too many shortages' },
    },
    openShortages: { type: Number, default: 0, min: 0 },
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
// the orders of a GSH
orderSchema.index({ batch: 1, createdAt: -1, _id: -1 }, { partialFilterExpression: { batch: { $exists: true } } });
orderSchema.index({ 'payment.verifiedAt': -1 });
// «فيها نواقص»: only the orders with an open shortage are in it
orderSchema.index({ openShortages: 1, createdAt: -1, _id: -1 }, { partialFilterExpression: { openShortages: { $gt: 0 } } });

export const Order = mongoose.model('Order', orderSchema);
