import mongoose from 'mongoose';
import { DEVICE_KINDS } from '@3allmoda/shared';

export const SESSION_KINDS = Object.freeze(['customer', 'admin']);
export const DEVICE_TYPES = Object.freeze(['mobile', 'tablet', 'desktop']);

/**
 * The device in detail, for the team («Samsung Galaxy A52 · Android 14 · Chrome 131») — read from the browser's
 * user-agent and client hints by core/device.js. Also copied into every visit.
 */
export const deviceSchema = new mongoose.Schema(
  {
    /** Fingerprint of what it was read from — the device is read again only when that changes. */
    key: { type: String, maxlength: 32 },
    type: { type: String, enum: DEVICE_KINDS },
    brand: { type: String, maxlength: 40 },
    model: { type: String, maxlength: 80 },
    os: { type: String, maxlength: 40 },
    osVersion: { type: String, maxlength: 20 },
    browser: { type: String, maxlength: 40 },
    browserVersion: { type: String, maxlength: 20 },
    /** The app whose built-in browser opened the site (Instagram, Facebook, TikTok…). */
    app: { type: String, maxlength: 40 },
  },
  { _id: false },
);

/**
 * One signed-in browser (a phone, a laptop…). The browser holds the token in an httpOnly
 * cookie; here we keep only an HMAC of its secret part, so a copy of the database can't sign anyone in.
 * See core/session.js.
 */
const sessionSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: SESSION_KINDS, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, required: true },
    tokenHash: { type: String, required: true, select: false },
    /** The account's tokenVersion when the session started — bumping it ends every session of the account. */
    tokenVersion: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true },

    /* What the owner of the account sees in «الأجهزة المسجّل منها» (no versions, nothing precise). */
    browser: { type: String, maxlength: 40 },
    os: { type: String, maxlength: 40 },
    deviceType: { type: String, enum: DEVICE_TYPES },
    country: { type: String, maxlength: 2 },
    /** Team accounts only — a customer's place is their country, never the city (core/session.js requestLocation). */
    city: { type: String, maxlength: 60 },
    /** Governorate / state (ISO 3166-2 code without the country) — team accounts only. */
    region: { type: String, maxlength: 3 },

    /* Customer presence — see services/presence.js. Only the team sees these. */
    device: { type: deviceSchema, default: undefined },
    /** Last moment the site was open and in use on this device (ends the current visit). */
    lastActiveAt: { type: Date },
    /** «Online» until then — extended by the page's beats, cut short when it says «away». */
    onlineUntil: { type: Date },
    /** The visit going on (or last) on this device. */
    visit: { type: mongoose.Schema.Types.ObjectId },

    /* For security investigations only — never sent to the apps. */
    ip: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 400 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB deletes ended sessions by itself
sessionSchema.index({ user: 1, kind: 1, lastSeenAt: -1 }); // an account's devices, most recent first

export const Session = mongoose.model('Session', sessionSchema);
