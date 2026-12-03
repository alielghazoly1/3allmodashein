import mongoose from 'mongoose';
import { loginProtection } from './plugins/loginProtection.js';

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    /** E.164 (+20XXXXXXXXXX) — also the customer's WhatsApp number. */
    phone: { type: String, required: true, unique: true, match: /^\+201[0125]\d{8}$/ },
    passwordHash: { type: String, required: true, select: false },
    isActive: { type: Boolean, default: true },
    /** Incremented to sign the customer out of every device. */
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);

customerSchema.plugin(loginProtection);
customerSchema.index({ createdAt: -1, _id: -1 }); // list paged by (createdAt, _id)

export const Customer = mongoose.model('Customer', customerSchema);
