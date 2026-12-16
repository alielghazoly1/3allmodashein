import mongoose from 'mongoose';
import { DEPOSIT_PLAN_LIMITS, SAR_RATE_LIMITS, SUPPORT_LIMITS } from '@3allmoda/shared';

/** «خطط الديبوزيت» (shared depositPlans.js): what the customer pays first → the riyal rate that comes with it. */
const depositPlanSchema = new mongoose.Schema(
  {
    percent: { type: Number, required: true, min: DEPOSIT_PLAN_LIMITS.minPercent, max: DEPOSIT_PLAN_LIMITS.maxPercent },
    rate: { type: Number, required: true, min: SAR_RATE_LIMITS.min, max: SAR_RATE_LIMITS.max },
  },
  { _id: false },
);

/** Site-wide settings the owner edits from the dashboard (a single document). */
const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'site', unique: true },
    supportWhatsapp: { type: String, match: /^\+201[0125]\d{8}$/ },
    supportInstagram: { type: String, maxlength: 300 },
    autoReplyEnabled: { type: Boolean, default: true },
    autoReplyMessage: { type: String, maxlength: SUPPORT_LIMITS.maxAutoReplyLength },
    /** One Saudi riyal in Egyptian pounds — SHEIN prices (riyals) are shown to us in pounds with it. */
    sarRate: { type: Number, min: SAR_RATE_LIMITS.min, max: SAR_RATE_LIMITS.max },
    depositPlans: {
      type: [depositPlanSchema],
      default: undefined,
      validate: { validator: (plans) => plans.length <= DEPOSIT_PLAN_LIMITS.max, message: 'خطط كتير' },
    },
    depositPlansUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    depositPlansUpdatedAt: Date,
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true },
);

export const Settings = mongoose.model('Settings', settingsSchema);
