import mongoose from 'mongoose';

export const SESSION_KINDS = Object.freeze(['customer', 'admin']);
export const DEVICE_TYPES = Object.freeze(['mobile', 'tablet', 'desktop']);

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
    city: { type: String, maxlength: 60 },
    country: { type: String, maxlength: 2 },

    /* For security investigations only — never sent to the apps. */
    ip: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 400 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB deletes ended sessions by itself
sessionSchema.index({ user: 1, kind: 1, lastSeenAt: -1 }); // an account's devices, most recent first

export const Session = mongoose.model('Session', sessionSchema);
