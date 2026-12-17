import * as ort from 'onnxruntime-web/webgpu';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { MODEL, average, cropsOf, pack, toInput } from './model';

/**
 * Makes fingerprints away from the page (it never freezes): { id, type: 'load' | 'embed', … } → { id, result | error };
 * while the model downloads, { progress: 0–1 }. The graphics chip does the work where the browser allows it.
 */

ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.href).href };
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';

const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');

async function download() {
  const response = await fetch(MODEL.url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok || !response.body) throw new Error('download');
  const bytes = new Uint8Array(MODEL.bytes);
  const reader = response.body.getReader();
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > MODEL.bytes) throw new Error('integrity');
    bytes.set(value, at);
    at += value.length;
    self.postMessage({ progress: at / MODEL.bytes });
  }
  if (at !== MODEL.bytes) throw new Error('download');
  return bytes;
}

async function modelBytes() {
  const cache = await caches.open(MODEL.cache).catch(() => null); // private windows have none
  const kept = await cache?.match(MODEL.url);
  const bytes = kept ? new Uint8Array(await kept.arrayBuffer()) : await download();
  if (hex(await crypto.subtle.digest('SHA-256', bytes)) !== MODEL.sha256) {
    await cache?.delete(MODEL.url);
    throw new Error('integrity');
  }
  if (!kept) await cache?.put(MODEL.url, new Response(bytes)).catch(() => {}); // no room on the device: downloaded again next time
  return bytes;
}

let session;
async function load() {
  session ??= (async () => {
    const bytes = await modelBytes();
    const gpu = await navigator.gpu?.requestAdapter().catch(() => null);
    if (gpu) {
      try {
        return await ort.InferenceSession.create(bytes, { executionProviders: ['webgpu'] });
      } catch {
        // this device's graphics can't run it: the processor does
      }
    }
    return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  })();
  try {
    return await session;
  } catch (err) {
    session = undefined; // asked again: tries again
    throw err;
  }
}

async function embed({ blob, url, mode }) {
  const model = await load();
  const file = blob ?? (await fetch(url, { credentials: 'omit' }).then((res) => (res.ok ? res.blob() : Promise.reject(new Error('photo')))));
  const bitmap = await createImageBitmap(file);
  const canvas = new OffscreenCanvas(MODEL.size, MODEL.size);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  const vectors = [];
  try {
    for (const { x, y, side } of cropsOf(bitmap.width, bitmap.height, mode)) {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, MODEL.size, MODEL.size);
      context.drawImage(bitmap, x, y, side, side, 0, 0, MODEL.size, MODEL.size);
      const input = new ort.Tensor('float32', toInput(context.getImageData(0, 0, MODEL.size, MODEL.size).data), [1, 3, MODEL.size, MODEL.size]);
      const { image_embeds: output } = await model.run({ pixel_values: input });
      vectors.push(Float32Array.from(await output.getData()));
    }
  } finally {
    bitmap.close();
  }
  return pack(mode === 'piece' ? [average(vectors)] : vectors);
}

// one at a time, in the order asked
let queue = Promise.resolve();
self.onmessage = ({ data: { id, type, ...args } }) => {
  queue = queue.then(async () => {
    try {
      self.postMessage({ id, result: type === 'load' ? Boolean(await load()) : await embed(args) });
    } catch (err) {
      self.postMessage({ id, error: ['integrity', 'photo', 'download'].includes(err?.message) ? err.message : `failed: ${err?.message ?? err}` });
    }
  });
};
