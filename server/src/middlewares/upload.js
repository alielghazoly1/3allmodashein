import multer from 'multer';
import { fileTypeFromBuffer } from 'file-type';
import { ORDER_LIMITS, SUPPORT_LIMITS, UPLOAD_LIMITS } from '@3allmoda/shared';
import { ApiError } from '../core/ApiError.js';

const ALLOWED_TYPES = new Set(UPLOAD_LIMITS.allowedImageMimeTypes);
const AUDIO_TYPES = new Set(UPLOAD_LIMITS.allowedAudioMimeTypes);
const FRIENDLY_NAMES = { gif: 'GIF', bmp: 'BMP', tif: 'TIFF', psd: 'PSD', ico: 'ICO', jxl: 'JPEG XL' };

/**
 * Files stay in memory (never written to disk) and go straight to Cloudinary.
 * We deliberately ignore the type the browser declares — phones often send
 * HEIC photos as "application/octet-stream" — and check the real content instead.
 */
const createMulter = (maxFiles) =>
  multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: UPLOAD_LIMITS.maxImageBytes,
      files: maxFiles,
      fields: 10,
      fieldSize: 64 * 1024,
      parts: maxFiles + 10,
    },
  });

/** Reads the file's real signature ("magic bytes") — a script renamed to .png is caught here. */
async function assertRealImages(files) {
  for (const file of files) {
    if (!file.buffer?.length) throw ApiError.badRequest('الملف فاضي — اختار الصورة تاني', undefined, 'EMPTY_FILE');

    const type = await fileTypeFromBuffer(file.buffer);
    if (type && ALLOWED_TYPES.has(type.mime)) continue;

    if (type?.mime === 'application/pdf') {
      throw ApiError.badRequest('ده ملف PDF — خد سكرين شوت للوصل وارفعه كصورة', undefined, 'UNSUPPORTED_FILE');
    }
    if (type?.mime.startsWith('video/')) {
      throw ApiError.badRequest('ده فيديو — ارفع صورة للوصل', undefined, 'UNSUPPORTED_FILE');
    }
    const name = type ? (FRIENDLY_NAMES[type.ext] ?? type.ext.toUpperCase()) : null;
    throw ApiError.badRequest(
      name ? `صيغة ${name} مش مدعومة — ارفع صورة JPG أو PNG` : 'الملف ده مش صورة سليمة — ارفع صورة JPG أو PNG',
      undefined,
      'UNSUPPORTED_FILE',
    );
  }
}

/** Single image field. */
export function imageUpload(field, { required = true, message = 'ارفع الصورة' } = {}) {
  return [
    createMulter(1).single(field),
    async (req, _res, next) => {
      if (!req.file) {
        if (required) throw ApiError.badRequest(message, [{ field, message }], 'FILE_REQUIRED');
        return next();
      }
      await assertRealImages([req.file]);
      next();
    },
  ];
}

/** Several images in one field. */
export function imagesUpload(field, maxFiles) {
  return [
    createMulter(maxFiles).array(field, maxFiles),
    async (req, _res, next) => {
      await assertRealImages(req.files ?? []);
      next();
    },
  ];
}

async function assertRealAudio(file, maxSeconds = UPLOAD_LIMITS.maxVoiceSeconds) {
  if (!file.buffer?.length) throw ApiError.badRequest('الفويس فاضي — سجّل تاني', undefined, 'EMPTY_FILE');
  if (file.size > UPLOAD_LIMITS.maxAudioBytes) {
    throw new ApiError(413, `الفويس طويل جداً — أقصى مدة ${maxSeconds / 60} دقايق`, undefined, 'FILE_TOO_LARGE');
  }
  // the real type from the file's bytes (not the name/header the browser sent): webm, ogg/opus, mp4/m4a, mp3, wav
  const type = await fileTypeFromBuffer(file.buffer);
  const mime = type?.mime.split(';')[0].trim(); // "audio/ogg; codecs=opus" → "audio/ogg"
  if (!mime || !AUDIO_TYPES.has(mime)) throw ApiError.badRequest('الملف ده مش تسجيل صوتي سليم', undefined, 'UNSUPPORTED_FILE');
}

/**
 * One file of an order being prepared (`file`), checked for what it is for (`purpose`): the receipt and the photos
 * must be real images, the voice note real audio. The file → req.file.
 */
export function orderFileUpload() {
  return [
    createMulter(1).single('file'),
    async (req, _res, next) => {
      const voice = req.body?.purpose === 'voice';
      if (!req.file) {
        const message = voice ? 'الفويس موصلش — سجّله تاني' : 'الصورة موصلتش — اختارها تاني';
        throw ApiError.badRequest(message, [{ field: 'file', message }], 'FILE_REQUIRED');
      }
      if (voice) await assertRealAudio(req.file, ORDER_LIMITS.maxVoiceSeconds);
      else await assertRealImages([req.file]);
      next();
    },
  ];
}

/**
 * Support messages: up to 4 photos (`images`) and one voice note (`voice`).
 * JSON requests (text only) pass straight through. Result → req.media = { images, voice }.
 */
export function supportMediaUpload() {
  return [
    createMulter(SUPPORT_LIMITS.maxImagesPerMessage + 1).fields([
      { name: 'images', maxCount: SUPPORT_LIMITS.maxImagesPerMessage },
      { name: 'voice', maxCount: 1 },
    ]),
    async (req, _res, next) => {
      const images = req.files?.images ?? [];
      const voice = req.files?.voice?.[0] ?? null;
      await assertRealImages(images);
      if (voice) await assertRealAudio(voice);
      req.media = { images, voice };
      next();
    },
  ];
}
