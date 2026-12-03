import mongoose from 'mongoose';
import { PERMISSIONS as P } from '@3allmoda/shared';
import { storageStatus } from '../../../services/storage.js';

const UPLOAD_MESSAGES = {
  ok: 'رفع الصور شغال',
  disabled: 'رفع الصور متوقف: مفاتيح Cloudinary مش موجودة في server/.env',
  misconfigured: 'رفع الصور متوقف: Cloudinary رافض الإعدادات — راجع مفاتيح Cloudinary في server/.env',
  unreachable: 'السيرفر مش قادر يوصل لـ Cloudinary دلوقتي (مشكلة اتصال مؤقتة غالباً)',
  unknown: 'لسه بنتأكد من رفع الصور',
};

const RESTART = 'وبعد ما تعدّل server/.env اقفل السيرفر وشغّله تاني (Ctrl+C ثم npm run dev).';

/** What to do about it, in Arabic, for the owner. */
function fixHint(state, detail = '') {
  if (state === 'disabled') {
    return `حط مفاتيح Cloudinary في server/.env (CLOUDINARY_CLOUD_NAME و CLOUDINARY_API_KEY و CLOUDINARY_API_SECRET) أو انسخ CLOUDINARY_URL كله من لوحة Cloudinary. ${RESTART}`;
  }
  if (/root|cloud_name|cloud name/i.test(detail)) {
    return `اسم الـ Cloud غلط: افتح لوحة Cloudinary وانسخ «Cloud name» اللي في أول الصفحة (مش اسم المفتاح Root) وحطه في CLOUDINARY_CLOUD_NAME — أو انسخ CLOUDINARY_URL كله. ${RESTART}`;
  }
  if (/api_key|api key/i.test(detail)) return `مفتاح CLOUDINARY_API_KEY غلط — انسخه تاني من صفحة API Keys في Cloudinary. ${RESTART}`;
  if (/signature|secret/i.test(detail)) return `CLOUDINARY_API_SECRET غلط — انسخه تاني من صفحة API Keys في Cloudinary. ${RESTART}`;
  if (state === 'unreachable') return 'غالباً مشكلة اتصال مؤقتة بين السيرفر و Cloudinary — لو استمرت راجع اتصال السيرفر بالإنترنت.';
  return null;
}

/**
 * Health of everything the platform depends on, for the dashboard banner.
 * Technical details (Cloudinary's exact words + how to fix) are shown to owners only.
 */
export async function systemStatus(req, res) {
  const uploads = await storageStatus({ maxAgeMs: 60_000 });
  const isOwner = req.admin.permissions.includes(P.ADMINS_MANAGE);
  const hint = isOwner ? fixHint(uploads.state, uploads.detail) : null;

  res.json({
    db: { state: mongoose.connection.readyState === 1 ? 'up' : 'down' },
    uploads: {
      state: uploads.state,
      message: UPLOAD_MESSAGES[uploads.state] ?? UPLOAD_MESSAGES.unknown,
      ...(isOwner && uploads.detail && { detail: uploads.detail }),
      ...(hint && { hint }),
      checkedAt: uploads.checkedAt ? new Date(uploads.checkedAt).toISOString() : null,
    },
  });
}
