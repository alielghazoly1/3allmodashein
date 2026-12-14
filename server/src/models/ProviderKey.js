import mongoose from 'mongoose';

/**
 * A data provider's API key set by the owner from the dashboard (services/shein/apiKey.js) — encrypted (AES-256-GCM):
 * the database never holds the key itself, and no answer ever sends it back (only its last 4 characters).
 * _id: the provider ('shein').
 */
const providerKeySchema = new mongoose.Schema(
  {
    _id: { type: String },
    iv: { type: String, required: true },
    tag: { type: String, required: true },
    data: { type: String, required: true },
    /** "••••59a5": enough to tell which key is in use. */
    hint: { type: String, required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true, versionKey: false, collection: 'provider_keys' },
);

export const ProviderKey = mongoose.model('ProviderKey', providerKeySchema);
