import mongoose from 'mongoose';
import { ADDRESS_LIMITS, EG_GOVERNORATES, SOURCE_EVIDENCE_LIST, TRAFFIC_CHANNELS } from '@3allmoda/shared';
import { loginProtection } from './plugins/loginProtection.js';

/** Where the customer first came from, captured by their browser before they signed up (see shared/tracking.js). */
const acquisitionSchema = new mongoose.Schema(
  {
    channel: { type: String, enum: TRAFFIC_CHANNELS, required: true },
    /** How we know (a tracking link, the app's in-app browser, the page they came from…). */
    via: { type: String, enum: SOURCE_EVIDENCE_LIST },
    /** The name in a custom tracking link (?utm_source=…) or the site that linked to us. */
    label: { type: String, maxlength: 60 },
    medium: { type: String, maxlength: 60 },
    campaign: { type: String, maxlength: 80 },
    referrer: { type: String, maxlength: 120 },
    landing: { type: String, maxlength: 200 },
    firstSeenAt: { type: Date },
  },
  { _id: false },
);

/** The shipping address of the customer's last order — the next order starts with it (they can change it). */
const savedAddressSchema = new mongoose.Schema(
  {
    governorate: { type: String, enum: EG_GOVERNORATES, required: true },
    area: { type: String, required: true, maxlength: ADDRESS_LIMITS.areaMax },
    details: { type: String, required: true, maxlength: ADDRESS_LIMITS.detailsMax },
  },
  { _id: false },
);

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    /** E.164 (+20XXXXXXXXXX) — also the customer's WhatsApp number. */
    phone: { type: String, required: true, unique: true, match: /^\+201[0125]\d{8}$/ },
    passwordHash: { type: String, required: true, select: false },
    isActive: { type: Boolean, default: true },
    /** Incremented to sign the customer out of every device. */
    tokenVersion: { type: Number, default: 0 },
    /** Written by the customer with their last order (each order keeps its own copy). */
    address: { type: savedAddressSchema, default: undefined },

    /* Tracking — only the team sees these (services/presence.js). */
    acquisition: { type: acquisitionSchema, default: undefined },
    /** Visits since tracking started (each visit is also kept in `visits` for PRESENCE.historyDays). */
    visits: { type: Number },
    lastSeenAt: { type: Date },
    /** «Online now» while this is in the future (the latest lease of any of the customer's devices). */
    onlineUntil: { type: Date },
    /** The country they last used the site from (ISO code, e.g. EG) — set at sign-up and at each visit; never the city. */
    country: { type: String, maxlength: 2 },
  },
  { timestamps: true },
);

customerSchema.plugin(loginProtection);
customerSchema.index({ createdAt: -1, _id: -1 }); // list paged by (createdAt, _id)
customerSchema.index({ 'acquisition.channel': 1, createdAt: -1, _id: -1 }); // «from Instagram», counts per channel
customerSchema.index({ onlineUntil: -1 }, { sparse: true }); // «online now» list and counter (only online customers are in range)

export const Customer = mongoose.model('Customer', customerSchema);
