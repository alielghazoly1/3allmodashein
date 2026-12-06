import mongoose from 'mongoose';
import { STAFF_UPLOADS } from '@3allmoda/shared';

const { ObjectId } = mongoose.Schema.Types;

/**
 * A photo a team member added while preparing an order's products, stored the moment it was picked (POST
 * /admin/uploads) so saving the list is instant and a weak network only ever retries one photo. When the list is
 * saved, its photos move into the order and these entries are deleted. Never saved within STAFF_UPLOADS.keepHours →
 * the file is deleted from storage and the entry too (modules/admin/uploads/staffUploads.service.js).
 */
const staffUploadSchema = new mongoose.Schema(
  {
    admin: { type: ObjectId, ref: 'Admin', required: true },
    purpose: { type: String, enum: STAFF_UPLOADS.purposes, required: true },
    media: {
      publicId: { type: String, required: true },
      version: Number,
      format: String,
      width: Number,
      height: Number,
      bytes: Number,
    },
    /** The order whose list is being saved with it right now — set before the order changes, so a file is never lost. */
    claimedFor: { type: ObjectId, ref: 'Order' },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

staffUploadSchema.index({ admin: 1, createdAt: -1 }); // a member's pending photos
staffUploadSchema.index({ createdAt: 1 }); // the clean-up: oldest first

export const StaffUpload = mongoose.model('StaffUpload', staffUploadSchema);
