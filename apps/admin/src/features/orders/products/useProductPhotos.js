import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { ORDER_LIMITS, UPLOAD_LIMITS } from '@3allmoda/shared';
import { getErrorDetails, prepareImage } from '@3allmoda/ui';
import { ordersApi } from '../ordersApi';
import { newKey } from './productsEditor';

const isPicture = (file) => file.type?.startsWith('image/') || /\.(heic|heif|jfif)$/i.test(file.name ?? '');
const CANCELLED = Symbol('cancelled');
const MAX_PARALLEL = 2;

/** Runs tasks `maxParallel` at a time, in order: queued(task) → its result. */
function createQueue(maxParallel) {
  const pending = [];
  let active = 0;
  const next = () => {
    while (active < maxParallel && pending.length) {
      const { task, resolve, reject } = pending.shift();
      active += 1;
      task()
        .then(resolve, reject)
        .finally(() => {
          active -= 1;
          next();
        });
    }
  };
  return (task) =>
    new Promise((resolve, reject) => {
      pending.push({ task, resolve, reject });
      next();
    });
}

/**
 * The photos of the products editor: each one is made small in the browser and uploaded the moment it is added
 * (two at a time), so saving the list is instant and a weak connection only ever retries one photo. The files stay
 * here (never in a store); the editor's state only holds plain data. Photos uploaded but never saved are deleted when
 * the editor closes without saving (the server deletes forgotten ones anyway).
 *   const photos = useProductPhotos(dispatch, state)
 *   photos.add(productKey | null, files) → a sentence about skipped files (or null); null product: one new product each
 */
export function useProductPhotos(dispatch, state) {
  const storeDispatch = useDispatch();
  const files = useRef(new Map()); // image key → { file, previewUrl, cancelled, request }
  const [queued] = useState(() => createQueue(MAX_PARALLEL)); // two photos at a time
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });

  const discard = useCallback(
    (id) => {
      const request = storeDispatch(ordersApi.endpoints.discardStaffFile.initiate(id));
      request.unwrap().catch(() => {}).finally(() => request.reset());
    },
    [storeDispatch],
  );

  const start = useCallback(
    (key) => {
      const entry = files.current.get(key);
      if (!entry) return;
      entry.cancelled = false;
      dispatch({ type: 'imageUpdated', key, changes: { status: 'uploading', error: null, id: null } });

      queued(async () => {
        if (entry.cancelled) throw CANCELLED;
        const body = await prepareImage(entry.file);
        if (entry.cancelled) throw CANCELLED;
        const form = new FormData();
        form.append('purpose', 'product');
        form.append('file', body, body.name || 'photo.jpg');
        const request = storeDispatch(ordersApi.endpoints.uploadStaffFile.initiate({ formData: form, uploadId: key }));
        entry.request = request;
        try {
          return await request.unwrap();
        } finally {
          request.reset();
        }
      })
        .then((upload) => {
          if (entry.cancelled) {
            discard(upload.id); // taken off while it was on its way
            return;
          }
          dispatch({ type: 'imageUpdated', key, changes: { status: 'uploaded', id: upload.id, url: upload.url, thumbUrl: upload.thumbUrl } });
        })
        .catch((error) => {
          if (error === CANCELLED || entry.cancelled) return;
          const { message, retryable } = getErrorDetails(error);
          dispatch({ type: 'imageUpdated', key, changes: { status: 'failed', error: message, retryable: retryable !== false } });
        });
    },
    [dispatch, queued, storeDispatch, discard],
  );

  /** Adds photos to a product (or one new product per photo) → a sentence about the files left out, or null. */
  const add = useCallback(
    (productKey, fileList) => {
      const picked = [...(fileList ?? [])];
      const pictures = picked.filter(isPicture);
      const usable = pictures.filter((file) => file.size <= UPLOAD_LIMITS.maxPickBytes);
      const current = stateRef.current;
      const product = productKey ? current.products.find((item) => item.key === productKey) : null;
      const room = product
        ? ORDER_LIMITS.maxProductImages - product.images.length
        : Math.min(ORDER_LIMITS.maxProducts - current.products.length, usable.length);
      const taken = usable.slice(0, Math.max(0, room));

      const images = taken.map((file) => {
        const key = newKey();
        files.current.set(key, { file, previewUrl: URL.createObjectURL(file), cancelled: false, request: null });
        return { key, id: null, status: 'uploading', url: null, thumbUrl: null, error: null };
      });
      if (product) dispatch({ type: 'imagesAdded', productKey, images });
      else dispatch({ type: 'productsAdded', products: images.map((image) => ({ images: [image] })) });
      images.forEach((image) => start(image.key));

      if (pictures.length < picked.length) return 'اختار صور بس (JPG أو PNG) — باقي الملفات اتشالت.';
      if (usable.length < pictures.length) return `في صورة كبيرة جداً (أكتر من ${UPLOAD_LIMITS.maxPickSizeMB} ميجا) — خد سكرين شوت بدلها.`;
      if (taken.length < usable.length) {
        return product ? `أقصى عدد ${ORDER_LIMITS.maxProductImages} صور للمنتج الواحد.` : `أقصى عدد ${ORDER_LIMITS.maxProducts} منتج في الطلب.`;
      }
      return null;
    },
    [dispatch, start],
  );

  /** Again, for a photo that failed (while its file is still here). */
  const retry = useCallback((key) => files.current.has(key) && start(key), [start]);

  /** Takes a photo off: its upload stops, and a copy stored a moment ago is deleted. */
  const remove = useCallback(
    (image) => {
      const entry = files.current.get(image.key);
      if (entry) {
        entry.cancelled = true;
        entry.request?.abort();
        URL.revokeObjectURL(entry.previewUrl);
        files.current.delete(image.key);
      }
      if (image.status === 'uploaded' && image.id) discard(image.id);
      dispatch({ type: 'imageRemoved', key: image.key });
    },
    [dispatch, discard],
  );

  /** The photos of a product removed with it. */
  const removeAll = useCallback((images) => images.forEach((image) => image.status !== 'saved' && remove(image)), [remove]);

  /** The browser's own copy of a photo (shown until the stored one is there). */
  const previewOf = useCallback((key) => files.current.get(key)?.previewUrl ?? null, []);

  /** Closing without saving: what was uploaded for nothing goes, and nothing keeps running. */
  const abandon = useCallback(() => {
    for (const product of stateRef.current.products) {
      for (const image of product.images) if (image.status === 'uploaded' && image.id) discard(image.id);
    }
    for (const entry of files.current.values()) {
      entry.cancelled = true;
      entry.request?.abort();
    }
  }, [discard]);

  // the browser's copies go with the editor
  useEffect(() => {
    const entries = files.current;
    return () => {
      for (const entry of entries.values()) URL.revokeObjectURL(entry.previewUrl);
      entries.clear();
    };
  }, []);

  return { add, retry, remove, removeAll, previewOf, abandon };
}
