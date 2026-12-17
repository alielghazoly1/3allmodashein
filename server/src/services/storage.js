import { v2 as cloudinary } from 'cloudinary';
import { UPLOAD_LIMITS } from '@3allmoda/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ApiError } from '../core/ApiError.js';

/**
 * Cloudinary storage.
 * Receipts, product photos and voice notes are uploaded as `authenticated` assets: they are
 * NOT publicly listable/guessable and can only be opened through URLs signed by this
 * server — and the server only signs them for people allowed to see them.
 */
const DELIVERY_TYPE = 'authenticated';

if (env.cloudinaryEnabled) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

/**
 * Images are made small BEFORE they are stored ("incoming transformation"):
 * longest side ≤ 1600px, smart quality, converted to WebP — a phone photo of a few MB
 * is stored as ~100–300 KB, a receipt screenshot as ~15–40 KB.
 * (No `allowed_formats` here: Cloudinary then skips the WebP conversion. The file type is
 * already verified from its real bytes in middlewares/upload.js before anything is sent.)
 */
export function imageUploadOptions(folder) {
  return {
    folder: `${env.CLOUDINARY_FOLDER}/${folder}`,
    type: DELIVERY_TYPE,
    resource_type: 'image',
    unique_filename: true,
    overwrite: false,
    transformation: [{ width: UPLOAD_LIMITS.maxStoredDimension, height: UPLOAD_LIMITS.maxStoredDimension, crop: 'limit', quality: 'auto:good' }],
    format: 'webp',
  };
}

/** Voice notes are stored as recorded (Cloudinary keeps audio under resource_type "video"). */
export function audioUploadOptions(folder) {
  return {
    folder: `${env.CLOUDINARY_FOLDER}/${folder}`,
    type: DELIVERY_TYPE,
    resource_type: 'video',
    unique_filename: true,
    overwrite: false,
  };
}

const VARIANTS = {
  thumb: { width: 480, height: 480, crop: 'limit' },
  full: { width: 1600, height: 1600, crop: 'limit' },
};

/* ───────────── errors: what went wrong at Cloudinary, in words people understand ───────────── */

const NETWORK_CODES = new Set(['ENOTFOUND', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'EPIPE', 'ESOCKETTIMEDOUT']);

/** misconfigured | unreachable | rejected | busy | failed */
export function classifyStorageError(raw) {
  const error = raw?.error ?? raw; // Admin API wraps errors in { error }
  const httpCode = error?.http_code;
  const detail = error?.message ?? String(error);

  let kind = 'failed';
  if (httpCode === 401 || httpCode === 403 || /cloud_name|api_key|api key|signature|credentials|account.*disabled/i.test(detail)) kind = 'misconfigured';
  else if (NETWORK_CODES.has(error?.code) || httpCode === 499 || /timeout|timed out|socket hang up|getaddrinfo/i.test(detail)) kind = 'unreachable';
  else if (httpCode === 420 || httpCode === 429) kind = 'busy';
  else if (httpCode === 400) kind = 'rejected';

  return { kind, httpCode, detail };
}

const CUSTOMER_ERRORS = {
  misconfigured: [503, 'UPLOAD_MISCONFIGURED', 'رفع الصور واقف مؤقتاً بسبب مشكلة في إعدادات السيرفر عندنا — الفريق اتبلغ. لو مستعجل ابعت الوصل لخدمة العملاء.'],
  unreachable: [503, 'UPLOAD_UNREACHABLE', 'خدمة رفع الصور مش بترد دلوقتي — جرب كمان دقيقة.'],
  busy: [503, 'UPLOAD_BUSY', 'في ضغط على خدمة رفع الصور دلوقتي — جرب بعد دقيقة.'],
  rejected: [400, 'UNSUPPORTED_FILE', 'الملف ده مش سليم أو صيغته مش مدعومة — جرب ملف تاني (مثلاً سكرين شوت للوصل).'],
  failed: [502, 'UPLOAD_FAILED', 'تعذر رفع الملف — جرب تاني، ولو المشكلة فضلت كلم خدمة العملاء.'],
};

/* ───────────── health: is uploading going to work right now? ───────────── */

let status = { state: 'unknown', detail: '', checkedAt: 0 };

function remember(state, detail = '') {
  status = { state, detail, checkedAt: Date.now() };
  return status;
}

/**
 * ok | misconfigured | unreachable | disabled — cached so we don't call Cloudinary on every request.
 * `detail` contains Cloudinary's own words (shown to the owner only).
 */
export async function storageStatus({ maxAgeMs = 5 * 60_000 } = {}) {
  if (!env.cloudinaryEnabled) return remember('disabled', 'CLOUDINARY_* keys are missing in server/.env');
  if (env.cloudinaryHint) return remember('misconfigured', env.cloudinaryHint);
  if (status.state !== 'unknown' && Date.now() - status.checkedAt < maxAgeMs) return status;

  try {
    await cloudinary.api.ping();
    return remember('ok');
  } catch (error) {
    const { kind, detail } = classifyStorageError(error);
    return remember(kind === 'misconfigured' ? 'misconfigured' : 'unreachable', detail);
  }
}

function assertEnabled() {
  if (!env.cloudinaryEnabled) {
    throw ApiError.unavailable('رفع الملفات مش متاح دلوقتي — الفريق اتبلغ، وتقدر تبعت لخدمة العملاء.', 'UPLOAD_DISABLED');
  }
  if (env.cloudinaryHint) {
    logger.error(env.cloudinaryHint);
    const [statusCode, code, message] = CUSTOMER_ERRORS.misconfigured;
    throw new ApiError(statusCode, message, undefined, code);
  }
}

/* ───────────── operations ───────────── */

function uploadBuffer(buffer, options) {
  assertEnabled();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error || !result) {
        const { kind, httpCode, detail } = classifyStorageError(error ?? 'empty response');
        if (kind === 'misconfigured' || kind === 'unreachable') remember(kind, detail);
        logger.error({ cloudinary: { kind, httpCode, detail } }, `Cloudinary upload failed (${kind}): ${detail}`);
        const [statusCode, code, message] = CUSTOMER_ERRORS[kind];
        return reject(new ApiError(statusCode, message, undefined, code));
      }
      if (status.state !== 'ok') remember('ok');
      resolve({
        publicId: result.public_id,
        version: result.version,
        format: result.format,
        width: result.width,
        height: result.height,
        bytes: result.bytes,
        duration: result.duration,
      });
    });
    stream.end(buffer);
  });
}

/** Uploads one image buffer; resolves with what we store in MongoDB. */
export function uploadImage(buffer, { folder }) {
  return uploadBuffer(buffer, imageUploadOptions(folder));
}

/** Uploads one voice note. */
export async function uploadAudio(buffer, { folder }) {
  return { ...(await uploadBuffer(buffer, audioUploadOptions(folder))), kind: 'audio' };
}

/** Uploads several images; if one fails, the ones already uploaded are removed. */
export async function uploadImages(buffers, options) {
  const results = await Promise.allSettled(buffers.map((buffer) => uploadImage(buffer, options)));
  const failed = results.find((result) => result.status === 'rejected');
  const uploaded = results.filter((result) => result.status === 'fulfilled').map((result) => result.value);

  if (failed) {
    await deleteImages(uploaded.map((image) => image.publicId));
    throw failed.reason;
  }
  return uploaded;
}

async function deleteAssets(publicIds, resourceType) {
  if (!env.cloudinaryEnabled || publicIds.length === 0) return;
  try {
    await cloudinary.api.delete_resources(publicIds, { type: DELIVERY_TYPE, resource_type: resourceType });
  } catch (err) {
    logger.warn({ err, publicIds }, 'Cloudinary clean-up failed');
  }
}

/**
 * Deletes many files of any kind for good (wiping the test data), 100 at a time — Cloudinary's most. Never throws.
 * → how many could not be deleted (logged)
 */
export async function deleteFiles(publicIds) {
  if (!env.cloudinaryEnabled) return 0;
  let failed = 0;
  for (let i = 0; i < publicIds.length; i += 100) {
    const ids = publicIds.slice(i, i + 100);
    try {
      await cloudinary.api.delete_resources(ids, { type: DELIVERY_TYPE, resource_type: 'image' });
      await cloudinary.api.delete_resources(ids, { type: DELIVERY_TYPE, resource_type: 'video' }); // the voice notes
    } catch (err) {
      failed += ids.length;
      logger.error({ err: classifyStorageError(err), ids }, 'Cloudinary: files of the wiped data were not deleted');
    }
  }
  return failed;
}

/** Best effort clean-up (never throws). */
export function deleteImages(publicIds) {
  return deleteAssets(publicIds, 'image');
}

/** Removes uploaded attachments of any kind: [{ kind: 'image' | 'audio', publicId }]. */
export async function deleteMedia(items = []) {
  await Promise.all([
    deleteAssets(items.filter((item) => item.kind !== 'audio').map((item) => item.publicId), 'image'),
    deleteAssets(items.filter((item) => item.kind === 'audio').map((item) => item.publicId), 'video'),
  ]);
}

/** Signed, optimized delivery URL (auto format + quality, metadata stripped). */
export function imageUrl(image, variant = 'full') {
  if (!env.cloudinaryEnabled || !image?.publicId) return null;
  return cloudinary.url(image.publicId, {
    type: DELIVERY_TYPE,
    sign_url: true,
    secure: true,
    version: image.version,
    transformation: [{ ...VARIANTS[variant], quality: 'auto', fetch_format: 'auto' }],
  });
}

/** Signed URL of a voice note, converted to MP3 so it plays on every phone and browser. */
export function audioUrl(audio) {
  if (!env.cloudinaryEnabled || !audio?.publicId) return null;
  return cloudinary.url(audio.publicId, {
    resource_type: 'video',
    type: DELIVERY_TYPE,
    sign_url: true,
    secure: true,
    version: audio.version,
    format: 'mp3',
  });
}
