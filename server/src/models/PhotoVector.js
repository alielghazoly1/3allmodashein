import mongoose from 'mongoose';
import { VISUAL } from '@3allmoda/shared';

/**
 * The «fingerprint» of a customer's photo (shared/sorting.js): what search by photo compares. Made once by whichever
 * team device opens the sorting desk first; made again if it is ever missing, so old ones simply expire.
 */
const photoVectorSchema = new mongoose.Schema(
  {
    /** The photo's own id + the version of the fingerprint. */
    _id: { type: String, maxlength: 160 },
    photo: { type: String, required: true },
    version: { type: String, required: true },
    /** VISUAL.dims signed bytes for each part of the photo. */
    vector: { type: Buffer, required: true, validate: (value) => value.length > 0 && value.length % VISUAL.dims === 0 },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

photoVectorSchema.index({ at: 1 }, { expireAfterSeconds: 120 * 24 * 60 * 60 });

export const PhotoVector = mongoose.model('PhotoVector', photoVectorSchema);
