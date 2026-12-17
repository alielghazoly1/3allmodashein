// Stand-in for Cloudinary during end-to-end tests: files live in memory and are served on :5056.
// POST http://localhost:5056/__fail-next          → the next upload fails like a broken Cloudinary config
// POST http://localhost:5056/__uploads?state=…    → what the health check reports (ok | misconfigured)
import { ApiError } from '../server/src/core/ApiError.js';

const state = (globalThis.__e2eStorage ??= { files: new Map(), failNext: false, counter: 0, uploads: { state: 'ok', detail: '' } });

export function classifyStorageError() {
  return { kind: 'failed', detail: 'fake' };
}

function failIfAsked() {
  if (!state.failNext) return;
  state.failNext = false;
  throw new ApiError(
    503,
    'رفع الصور واقف مؤقتاً بسبب مشكلة في إعدادات السيرفر عندنا — الفريق اتبلغ. لو مستعجل ابعت الوصل لخدمة العملاء.',
    undefined,
    'UPLOAD_MISCONFIGURED',
  );
}

function store(buffer, folder, type) {
  state.counter += 1;
  const publicId = `e2e/${folder}/file-${state.counter}`;
  state.files.set(publicId, { buffer, type });
  return publicId;
}

export async function uploadImage(buffer, { folder }) {
  failIfAsked();
  const publicId = store(buffer, folder, 'image/png');
  return { publicId, version: 1, format: 'png', width: 800, height: 600, bytes: buffer.length };
}

export async function uploadImages(buffers, options) {
  return Promise.all(buffers.map((buffer) => uploadImage(buffer, options)));
}

export async function uploadAudio(buffer, { folder }) {
  failIfAsked();
  const publicId = store(buffer, folder, 'audio/webm');
  return { publicId, version: 1, format: 'webm', bytes: buffer.length, duration: 2, kind: 'audio' };
}

export async function deleteImages() {}
export async function deleteMedia() {}
export async function deleteFiles() {
  return 0;
}

const fileUrl = (item) => (item?.publicId ? `http://localhost:5056/${encodeURIComponent(item.publicId)}` : null);
export const imageUrl = (image) => fileUrl(image);
export const audioUrl = (audio) => fileUrl(audio);

export async function storageStatus() {
  return { ...state.uploads, checkedAt: Date.now() };
}
