import { MODEL } from './model';

/**
 * The worker that makes fingerprints, as one small store for the whole dashboard:
 *   status — off (never prepared on this device) · loading (progress 0–1) · ready · error
 * Started the first time search by photo is wanted — its model is ~80 MB, downloaded once per device.
 */
const PREPARED = `visual-ready:${MODEL.cache}`;
const supported = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof WebAssembly !== 'undefined' && Boolean(globalThis.crypto?.subtle);

let worker = null;
let nextId = 1;
const waiting = new Map();
const listeners = new Set();
let state = { status: supported ? 'off' : 'unsupported', progress: 0 };

function set(next) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const getState = () => state;

function fail(error) {
  waiting.forEach(({ reject }) => reject(error));
  waiting.clear();
  worker?.terminate();
  worker = null;
}

function ask(type, args = {}) {
  if (!worker) {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.progress !== undefined) return set({ progress: data.progress });
      const entry = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) entry?.reject(new Error(data.error));
      else entry?.resolve(data.result);
    };
    worker.onerror = () => {
      fail(new Error('worker'));
      set({ status: 'error' });
    };
  }
  return new Promise((resolve, reject) => {
    const id = nextId;
    nextId += 1;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, type, ...args });
  });
}

/** Prepared on this device before: the model is (most likely) in its cache. */
export const wasPrepared = () => {
  try {
    return supported && localStorage.getItem(PREPARED) === '1';
  } catch {
    return false;
  }
};

let loading = null;
/** Gets the model ready (downloads it the first time). Throws when it can't. */
export function prepare() {
  if (!supported) return Promise.reject(new Error('unsupported'));
  if (state.status === 'ready') return Promise.resolve();
  loading ??= (async () => {
    set({ status: 'loading', progress: 0 });
    try {
      await ask('load');
      set({ status: 'ready', progress: 1 });
      try {
        localStorage.setItem(PREPARED, '1');
      } catch {
        // private window: asked again next time
      }
    } catch (err) {
      fail(err);
      set({ status: 'error' });
      throw err;
    } finally {
      loading = null;
    }
  })();
  return loading;
}

/** The fingerprint (base64) of the piece in hand — a File — or of a customer's photo — its address. */
export const embedPiece = (blob) => ask('embed', { blob, mode: 'piece' });
export const embedPhoto = (url) => ask('embed', { url, mode: 'photo' });
