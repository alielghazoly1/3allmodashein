import { nanoid } from '@reduxjs/toolkit';
import { ORDER_LIMITS, orderProductsSchema } from '@3allmoda/shared';

/**
 * The state of the products editor (one order's list, as the team prepares it):
 *   products: [{ key, id, link, note, qty, images: [image] }]   id: the saved product (null for a new one)
 *   image: { key, id, status: 'saved' | 'uploading' | 'uploaded' | 'failed', url, thumbUrl, error, retryable }
 *     saved — the order already has it · uploaded — stored a moment ago, the order takes it when the list is saved
 *   dirty — something changed since the editor opened
 * Pure functions: the photos themselves (files, uploads) live in useProductPhotos.
 */

export const newKey = () => nanoid(10);

const blankProduct = ({ link = '', note = '', qty = 1, images = [] } = {}) => ({ key: newKey(), id: null, link, note, qty, images });

/** The editor, opened on the order's list (or on the customer's links when the list is still empty and `fromLinks`). */
export function initialEditor(order, { fromLinks = false } = {}) {
  const saved = (order.products ?? []).map((product) => ({
    key: newKey(),
    id: product.id ?? null,
    link: product.link ?? '',
    note: product.note ?? '',
    qty: product.qty ?? 1,
    images: (product.images ?? []).map((image) => ({ key: newKey(), id: image.id, status: 'saved', url: image.url, thumbUrl: image.thumbUrl })),
  }));
  const seeded = !saved.length && fromLinks ? order.links.map((link) => blankProduct({ link })) : [];
  return { rev: order.productsRev ?? 0, products: saved.length ? saved : seeded, dirty: seeded.length > 0 || Boolean(order.productsLegacy) };
}

const mapImages = (state, fn) => ({
  ...state,
  products: state.products.map((product) => ({ ...product, images: fn(product.images, product) })),
});

export function editorReducer(state, action) {
  switch (action.type) {
    case 'productsAdded': {
      const room = ORDER_LIMITS.maxProducts - state.products.length;
      const added = action.products.slice(0, Math.max(0, room)).map((product) => ({ ...blankProduct(product), ...(product.key && { key: product.key }) }));
      return { ...state, products: [...state.products, ...added], dirty: true };
    }
    case 'productRemoved':
      return { ...state, products: state.products.filter((product) => product.key !== action.key), dirty: true };
    case 'productChanged':
      return {
        ...state,
        products: state.products.map((product) => (product.key === action.key ? { ...product, [action.field]: action.value } : product)),
        dirty: true,
      };
    case 'imagesAdded':
      return {
        ...state,
        products: state.products.map((product) => (product.key === action.productKey ? { ...product, images: [...product.images, ...action.images] } : product)),
        dirty: true,
      };
    case 'imageUpdated':
      return mapImages(state, (images) => images.map((image) => (image.key === action.key ? { ...image, ...action.changes } : image)));
    case 'imageRemoved':
      return { ...mapImages(state, (images) => images.filter((image) => image.key !== action.key)), dirty: true };
    default:
      return state;
  }
}

/** Every photo of the editor, with its product. */
export const allImages = (state) => state.products.flatMap((product) => product.images.map((image) => ({ image, product })));

/** What the API takes: { rev, products: [{ id?, link, note, qty, images: [ids] }] } */
export const toPayload = (state) => ({
  rev: state.rev,
  products: state.products.map((product) => ({
    ...(product.id && { id: product.id }),
    link: product.link,
    note: product.note,
    qty: product.qty,
    images: product.images.filter((image) => image.id).map((image) => image.id),
  })),
});

/**
 * What stops the list from being saved → { byKey: { [productKey]: message }, general } (empty: ready).
 * The same rules as the API (orderProductsSchema), shown on the product they are about.
 */
export function editorProblems(state) {
  const byKey = {};
  let general = null;
  for (const product of state.products) {
    if (product.images.some((image) => image.status === 'failed')) byKey[product.key] = 'في صورة مترفعتش — دوس عليها عشان تحاول تاني، أو شيلها';
  }
  const parsed = orderProductsSchema.safeParse(toPayload(state));
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const [, index] = issue.path;
      const product = typeof index === 'number' ? state.products[index] : null;
      if (product) byKey[product.key] ??= issue.message;
      else general ??= issue.message;
    }
  }
  return { byKey, general };
}

/** The API's own answer (422), shown on the product it is about: products.3.link → the 4th product. */
export function serverProblems(state, errors = []) {
  const byKey = {};
  let general = null;
  for (const { field = '', message } of errors) {
    const [root, index] = field.split('.');
    const product = root === 'products' && index !== undefined ? state.products[Number(index)] : null;
    if (product) byKey[product.key] ??= message;
    else general ??= message;
  }
  return { byKey, general };
}

export const piecesOf = (state) => state.products.reduce((sum, product) => sum + (Number(product.qty) || 1), 0);
