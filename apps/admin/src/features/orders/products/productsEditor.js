import { nanoid } from '@reduxjs/toolkit';
import { ORDER_LIMITS, orderProductsSchema, sameSheinProduct } from '@3allmoda/shared';

/**
 * The state of the products editor (one order's list, as the team prepares it):
 *   products: [{ key, id, link, note, qty, images: [image], photo }]   id: the saved product (null for a new one)
 *     photo — the ref of the customer's photo the product was made from (a link put on that photo), or null
 *   image: { key, id, status: 'saved' | 'uploading' | 'uploaded' | 'failed', url, thumbUrl, error, retryable }
 *     saved — the order already has it · uploaded — stored a moment ago, the order takes it when the list is saved
 *   dirty — something changed since the editor opened
 * Pure functions: the photos themselves (files, uploads) live in useProductPhotos.
 */

export const newKey = () => nanoid(10);

const blankProduct = ({ link = '', note = '', qty = 1, images = [], photo = null } = {}) => ({ key: newKey(), id: null, link, note, qty, images, photo });

/**
 * A link put on one of the customer's photos (the same rules as the API, PATCH …/request-images/:ref):
 *   the photo already has its product → its link changes
 *   a product has this link and no photo → the photo joins it · else → a new product: the link + the photo
 */
function linkPhoto(state, { ref, link }) {
  const current = state.products.find((product) => product.photo === ref);
  if (current) return state.products.map((product) => (product === current ? { ...product, link } : product));
  const joined = state.products.find((product) => !product.photo && sameSheinProduct(product.link, link));
  if (joined) return state.products.map((product) => (product === joined ? { ...product, photo: ref } : product));
  if (state.products.length >= ORDER_LIMITS.maxProducts) return state.products;
  return [...state.products, blankProduct({ link, photo: ref })];
}

/** The photo leaves its product: taken off the list when the photo and the link were all it had. */
function unlinkPhoto(state, { ref }) {
  return state.products.flatMap((product) => {
    if (product.photo !== ref) return [product];
    return product.note.trim() || product.images.length ? [{ ...product, photo: null }] : [];
  });
}

/** The editor, opened on the order's list (the customer's own request is shown beside it, never copied into it). */
export function initialEditor(order) {
  const saved = (order.products ?? []).map((product) => ({
    key: newKey(),
    id: product.id ?? null,
    link: product.link ?? '',
    note: product.note ?? '',
    qty: product.qty ?? 1,
    images: (product.images ?? []).map((image) => ({ key: newKey(), id: image.id, status: 'saved', url: image.url, thumbUrl: image.thumbUrl })),
    photo: product.photo?.ref ?? null,
  }));
  return { rev: order.productsRev ?? 0, products: saved, dirty: Boolean(order.productsLegacy) };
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
    case 'photoLinked':
      return { ...state, products: linkPhoto(state, action), dirty: true };
    case 'photoUnlinked':
      return { ...state, products: unlinkPhoto(state, action), dirty: true };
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
    ...(product.photo && { photo: product.photo }),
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
