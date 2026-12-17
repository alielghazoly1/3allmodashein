import mongoose from 'mongoose';

const sealed = new mongoose.Schema({ iv: String, tag: String, data: String }, { _id: false });

/**
 * A team member's Google Authenticator (TOTP), asked for by «تصفير بيانات التجربة». The secret is encrypted
 * (core/secrets.js) and never sent back once linked. _id: the member. A lost phone: delete their document, link again.
 */
const adminAuthenticatorSchema = new mongoose.Schema(
  {
    _id: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    secret: { type: sealed, required: true },
    /** Set once a first code was right: until then it opens nothing. */
    confirmedAt: Date,
    /** The last 30-second step whose code was used: a code works once. */
    lastStep: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false, collection: 'admin_authenticators' },
);

export const AdminAuthenticator = mongoose.model('AdminAuthenticator', adminAuthenticatorSchema);
