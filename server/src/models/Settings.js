import mongoose from 'mongoose';
import { SUPPORT_LIMITS } from '@3allmoda/shared';

/** Site-wide settings the owner edits from the dashboard (a single document). */
const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'site', unique: true },
    supportWhatsapp: { type: String, match: /^\+201[0125]\d{8}$/ },
    supportInstagram: { type: String, maxlength: 300 },
    autoReplyEnabled: { type: Boolean, default: true },
    autoReplyMessage: { type: String, maxlength: SUPPORT_LIMITS.maxAutoReplyLength },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true },
);

export const Settings = mongoose.model('Settings', settingsSchema);
