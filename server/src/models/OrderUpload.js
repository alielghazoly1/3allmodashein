import mongoose from 'mongoose';
import { ORDER_UPLOADS } from '@3allmoda/shared';

const { ObjectId } = mongoose.Schema.Types;

/**
 * A file of an order the customer is still preparing: the receipt, a photo or the voice note, uploaded as soon as it
 * was picked (POST /orders/uploads) so that sending the order is instant and a weak network only ever retries one file.
 * When the order is sent, its files move into it and these entries are deleted. Never sent within
 * ORDER_UPLOADS.keepHours → the file is deleted from storage and the entry too (services/orderUploads.js).
 */
const orderUploadSchema = new mongoose.Schema(
  {
    customer: { type: ObjectId, ref: 'Customer', required: true },
    purpose: { type: String, enum: ORDER_UPLOADS.purposes, required: true },
    /** What the order will keep (private Cloudinary asset). */
    media: {
      publicId: { type: String, required: true },
      version: Number,
      format: String,
      width: Number,
      height: Number,
      bytes: Number,
      duration: Number,
      waveform: { type: [Number], default: undefined },
    },
    /** The draft (POST /orders) using it right now — two orders can never take the same file. */
    claimedBy: { type: String, maxlength: 64 },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

orderUploadSchema.index({ customer: 1, createdAt: -1 }); // a customer's pending files
orderUploadSchema.index({ createdAt: 1 }); // the clean-up: oldest first

export const OrderUpload = mongoose.model('OrderUpload', orderUploadSchema);
