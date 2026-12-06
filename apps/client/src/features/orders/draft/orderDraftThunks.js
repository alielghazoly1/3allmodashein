import { nanoid } from '@reduxjs/toolkit';
import { ORDER_LIMITS, UPLOAD_LIMITS, addressSchema, findGovernorate, orderRequestProblem } from '@3allmoda/shared';
import { getErrorDetails, prepareImage } from '@3allmoda/ui';
import { ordersApi } from '../ordersApi';
import { draftFiles } from './draftFiles';
import { loadDraft } from './draftStorage';
import { draftItems, findItem, orderDraftActions as A } from './orderDraftSlice';

/**
 * What the customer does on «تأكيد طلب جديد», as thunks: every file is uploaded the moment it is picked (so sending is
 * instant, and a weak network only ever retries one file), can be retried or taken off, and the order is sent once
 * every file has arrived. Plain thunks on purpose: files never travel through actions (the store holds plain data).
 */

const draftOf = (getState) => getState().orderDraft;
const newKey = () => `f-${nanoid(12)}`;
const isPicture = (file) => file.type?.startsWith('image/') || /\.(heic|heif|jfif)$/i.test(file.name ?? '');

/* ───────────── uploads: two at a time, so photos picked together never choke a weak connection ───────────── */

const MAX_PARALLEL = 2;
const queue = [];
let active = 0;

function runQueued(task) {
  return new Promise((resolve, reject) => {
    queue.push({ task, resolve, reject });
    runNext();
  });
}

function runNext() {
  while (active < MAX_PARALLEL && queue.length) {
    const { task, resolve, reject } = queue.shift();
    active += 1;
    task()
      .then(resolve, reject)
      .finally(() => {
        active -= 1;
        runNext();
      });
  }
}

/** Runs a request outside any component, and leaves nothing of it behind in the store. */
async function call(dispatch, endpoint, arg, onStart) {
  const request = dispatch(endpoint.initiate(arg));
  onStart?.(request);
  try {
    return await request.unwrap();
  } finally {
    request.reset();
  }
}

/** Best effort: the server deletes files nobody sent anyway. */
function discardUploaded(dispatch, upload) {
  if (upload?.id) call(dispatch, ordersApi.endpoints.discardOrderFile, upload.id).catch(() => {});
}

/** An error as plain data (it is kept in the store, and shown by <ErrorAlert>). */
const plainError = (error) =>
  error instanceof Error || !error || typeof error !== 'object'
    ? { status: 'CUSTOM_ERROR', error: String(error?.message ?? error), data: { message: 'حصلت مشكلة غير متوقعة — جرب تاني.' } }
    : { status: error.status, originalStatus: error.originalStatus, error: error.error, data: error.data };

const CANCELLED = Symbol('cancelled');

/** Uploads one file of the draft (again, after a failure). Its item follows: uploading → uploaded | failed. */
const uploadItem = (key) => async (dispatch, getState) => {
  const item = findItem(draftOf(getState), key);
  const file = draftFiles.get(key);
  if (!item || !file) return;
  dispatch(A.itemUpdated({ key, changes: { status: 'uploading', error: null, problem: null, upload: null } }));

  const control = { cancelled: false, request: null };
  const job = runQueued(async () => {
    if (control.cancelled) throw CANCELLED;
    const voice = item.purpose === 'voice';
    const body = voice ? file : await prepareImage(file); // photos are made small in the browser first
    if (control.cancelled) throw CANCELLED;
    const form = new FormData();
    form.append('purpose', item.purpose);
    if (voice && item.waveform?.length) form.append('waveform', JSON.stringify(item.waveform));
    form.append('file', body, voice ? item.name : body.name || 'photo.jpg');
    return call(dispatch, ordersApi.endpoints.uploadOrderFile, { formData: form, uploadId: key }, (request) => {
      control.request = request;
    });
  });
  draftFiles.track(key, job, () => {
    control.cancelled = true;
    control.request?.abort();
  });

  try {
    const upload = await job;
    if (control.cancelled || !findItem(draftOf(getState), key)) {
      discardUploaded(dispatch, upload); // taken off the page while it was on its way
      return;
    }
    dispatch(A.itemUpdated({ key, changes: { status: 'uploaded', upload, error: null } }));
  } catch (error) {
    if (error === CANCELLED || control.cancelled) return;
    const { message, retryable } = getErrorDetails(error);
    // problem: the API's whole answer (reference number…), for an explanation with a way to reach support
    const problem = error instanceof Error ? null : plainError(error);
    dispatch(A.itemUpdated({ key, changes: { status: 'failed', error: message, retryable: retryable !== false, problem } }));
  }
};

function addFile(dispatch, purpose, file, extra = {}) {
  const key = newKey();
  draftFiles.put(key, file);
  dispatch(A.itemAdded({ key, purpose, name: file.name ?? '', size: file.size, status: 'uploading', error: null, retryable: true, upload: null, ...extra }));
  dispatch(uploadItem(key));
}

/* ───────────── what the page calls ───────────── */

/**
 * The page opened for this account: the draft in memory if it is theirs, otherwise the one saved on this device.
 * `address`: the address of their last order (their account) — a new draft starts with it.
 */
export const openDraft = (owner, address = null) => (dispatch, getState) => {
  if (!owner || draftOf(getState).owner === owner) return;
  draftFiles.clear();
  dispatch(A.draftOpened({ owner, saved: loadDraft(owner), address }));
};

/** One field of the shipping address. */
export const changeAddress = (field, value) => A.addressChanged({ field, value });

/** Takes a file off the page: its upload stops, and its stored copy is deleted. */
export const removeItem = (key) => (dispatch, getState) => {
  const item = findItem(draftOf(getState), key);
  if (!item) return;
  draftFiles.drop(key);
  dispatch(A.itemRemoved(key));
  discardUploaded(dispatch, item.upload);
};

/** Step 1 — the receipt (a new one replaces the one before). */
export const pickReceipt = (file) => (dispatch, getState) => {
  const current = draftOf(getState).receipt;
  if (current) dispatch(removeItem(current.key));
  addFile(dispatch, 'receipt', file);
};

/** Photos of the products → a sentence about any file left out (or null). */
export const pickImages = (fileList) => (dispatch, getState) => {
  const files = [...(fileList ?? [])];
  const pictures = files.filter(isPicture);
  const usable = pictures.filter((file) => file.size <= UPLOAD_LIMITS.maxPickBytes);
  const room = Math.max(0, ORDER_LIMITS.maxRequestImages - draftOf(getState).images.length);
  for (const file of usable.slice(0, room)) addFile(dispatch, 'image', file);

  if (pictures.length < files.length) return 'ابعت صور بس (JPG أو PNG) — باقي الملفات اتشالت.';
  if (usable.length < pictures.length) return `في صورة كبيرة جداً (أكتر من ${UPLOAD_LIMITS.maxPickSizeMB} ميجا) — خد سكرين شوت بدلها.`;
  if (usable.length > room) {
    return room
      ? `أقصى عدد ${ORDER_LIMITS.maxRequestImages} صور في الطلب — اتضاف أول ${room} بس.`
      : `أقصى عدد ${ORDER_LIMITS.maxRequestImages} صور في الطلب — شيل صورة الأول.`;
  }
  return null;
};

/** The voice note — one per order: a new recording replaces it. */
export const attachVoice = (recording) => (dispatch, getState) => {
  const current = draftOf(getState).voice;
  if (current) dispatch(removeItem(current.key));
  addFile(dispatch, 'voice', recording.blob, {
    name: recording.fileName,
    duration: recording.duration,
    waveform: recording.waveform,
    reachedLimit: Boolean(recording.reachedLimit),
  });
};

/** Again, for a file that failed — while it is still on this device (after a reload it has to be picked again). */
export const retryItem = (key) => (dispatch) => {
  if (draftFiles.has(key) && !draftFiles.isUploading(key)) dispatch(uploadItem(key));
};

/** Back online: every file that failed because of the network goes again by itself. */
export const retryFailed = () => (dispatch, getState) => {
  for (const item of draftItems(draftOf(getState))) {
    if (item.status === 'failed' && item.retryable) dispatch(retryItem(item.key));
  }
};

/* ───────────── sending ───────────── */

/** What still stops the draft from being sent → { receipt?, details?, files? } (empty: ready). */
export function draftProblems(draft) {
  const problems = {};
  if (!draft.receipt) problems.receipt = 'ارفع صورة وصل الدفع';
  else if (draft.receipt.status === 'failed') {
    problems.receipt = draft.receipt.retryable ? 'صورة الوصل مترفعتش — دوس «حاول تاني»' : 'صورة الوصل مترفعتش — اختار صورة تانية';
  }
  const details = orderRequestProblem({ details: draft.details, images: draft.images.length, voice: Boolean(draft.voice) });
  if (details) problems.details = details;
  if ([...draft.images, draft.voice].some((item) => item?.status === 'failed')) {
    problems.files = 'في ملف مترفعش — دوس «حاول تاني» عليه أو شيله';
  }
  const address = addressProblems(draft.address);
  if (address) problems.address = address;
  return problems;
}

/** The address as it is sent: a governorate typed in full («منوفية») becomes its name in the list. */
const shippingAddress = (address) => ({ ...address, governorate: findGovernorate(address.governorate) ?? address.governorate });

/** What is missing in the shipping address → { governorate?, area?, details? } (null: complete). The API's rules. */
function addressProblems(address) {
  const parsed = addressSchema.safeParse(shippingAddress(address));
  if (parsed.success) return null;
  const problems = {};
  for (const issue of parsed.error.issues) problems[issue.path[0] ?? 'details'] ??= issue.message;
  return problems;
}

const hasProblems = (problems) => Object.keys(problems).length > 0;
const stillUploading = (draft) => draftItems(draft).some((item) => item.status === 'uploading');

/** The server no longer has some files (deleted after a long wait): those still on this device go again by themselves. */
function reuploadMissing(dispatch, draft, fields = []) {
  for (const { field, message } of fields) {
    const item = field === 'receipt' ? draft.receipt : field === 'voice' ? draft.voice : draft.images[Number(field.split('.')[1])];
    if (!item) continue;
    if (draftFiles.has(item.key)) dispatch(uploadItem(item.key));
    else dispatch(A.itemUpdated({ key: item.key, changes: { status: 'failed', error: message, retryable: false, problem: null, upload: null } }));
  }
}

/**
 * Sends the order once every file has arrived → { order } | { problems } (shown on the page) | { error } | { busy }.
 * Sending again after a lost answer is safe: the same draftId returns the same order.
 */
export const sendOrder = () => async (dispatch, getState) => {
  if (draftOf(getState).sending !== 'idle') return { busy: true };

  let problems = draftProblems(draftOf(getState));
  if (hasProblems(problems)) {
    dispatch(A.errorsShown(problems));
    return { problems };
  }

  if (stillUploading(draftOf(getState))) {
    dispatch(A.sendingChanged('waiting'));
    // photos added while waiting are waited for too
    while (stillUploading(draftOf(getState)) && draftFiles.running().length) {
      await Promise.allSettled(draftFiles.running());
      await Promise.resolve(); // let each upload record its result first
    }
    problems = draftProblems(draftOf(getState));
    if (!hasProblems(problems) && stillUploading(draftOf(getState))) problems.files = 'لسه في ملف بيترفع — استنى ثانية وجرب تاني';
    if (hasProblems(problems)) {
      dispatch(A.sendingChanged('idle'));
      dispatch(A.errorsShown(problems));
      return { problems };
    }
  }

  dispatch(A.sendingChanged('sending'));
  const draft = draftOf(getState);
  try {
    const order = await call(dispatch, ordersApi.endpoints.createOrder, {
      draftId: draft.draftId,
      receipt: draft.receipt.upload.id,
      details: draft.details,
      images: draft.images.map((item) => item.upload.id),
      ...(draft.voice && { voice: draft.voice.upload.id }),
      address: shippingAddress(draft.address),
    });
    draftFiles.clear();
    dispatch(A.draftSent());
    return { order };
  } catch (error) {
    const fields = Array.isArray(error?.data?.errors) ? error.data.errors : [];
    if (error?.data?.code === 'UPLOAD_MISSING') {
      // the server no longer has some files: they go again, and the customer sends once they are back
      reuploadMissing(dispatch, draft, fields);
      dispatch(A.sendingChanged('idle'));
      const missing = { files: 'في ملفات كانت اتمسحت عندنا لأنها فضلت مدة طويلة من غير إرسال — بنرفعها تاني، ابعت الطلب بعدها' };
      dispatch(A.errorsShown(missing));
      return { problems: missing };
    }
    const onPage = fields.filter((item) => item.field === 'receipt' || item.field === 'details' || String(item.field ?? '').startsWith('address.'));
    if (onPage.length) {
      // the server's own check (the same rules as the page): shown where it applies
      const shown = {};
      for (const { field, message } of onPage) {
        if (field.startsWith('address.')) shown.address = { ...shown.address, [field.slice('address.'.length)]: message };
        else shown[field] = message;
      }
      dispatch(A.sendingChanged('idle'));
      dispatch(A.errorsShown(shown));
      return { problems: shown };
    }
    const plain = plainError(error);
    dispatch(A.sendFailed(plain));
    return { error: plain };
  }
};
