/**
 * Validation schemas shared by the API (authoritative validation) and the React
 * forms (instant feedback). One source of truth → the same rules and the same
 * Arabic error messages everywhere.
 */
import { z } from 'zod';
import { isValidEgyptianPhone, normalizeEgyptianPhone, toLatinDigits } from './phone.js';
import { findOrderLinks, firstSheinLink, MAX_LINK_LENGTH } from './links.js';
import { sanitizeText } from './text.js';
import { ORDER_LIMITS, ORDER_UPLOADS, PASSWORD_RULES, STAFF_UPLOADS, SUPPORT_LIMITS } from './constants.js';
import { ADDRESS_LIMITS, EG_GOVERNORATES } from './address.js';
import { GSH, SHIPPING_METHOD_LIST, normalizeGshNumber, splitGshNumbers } from './batches.js';
import { ROLE_LIST } from './roles.js';
import { SIMPLE_STATUS_TARGETS } from './orderStatus.js';
import { SUPPORT_TOPIC_LIST } from './support.js';
import { SOURCE_EVIDENCE_LIST, TRAFFIC_CHANNELS } from './tracking.js';

/* ───────────────────────── building blocks ───────────────────────── */

export const nameSchema = z
  .string({ error: 'الاسم مطلوب' })
  .trim()
  .min(2, 'الاسم لازم يكون حرفين على الأقل')
  .max(60, 'الاسم طويل جداً (أقصى حد 60 حرف)')
  .regex(/^[\p{L}\p{M}][\p{L}\p{M}\s.'-]*$/u, 'الاسم لازم يكون حروف بس')
  .transform((value) => value.replace(/\s+/g, ' '));

export const phoneSchema = z
  .string({ error: 'رقم الموبايل مطلوب' })
  .trim()
  .min(1, 'رقم الموبايل مطلوب')
  .max(25, 'رقم الموبايل غير صحيح')
  .refine(isValidEgyptianPhone, 'رقم موبايل مصري غير صحيح، مثال: 01012345678')
  .transform(normalizeEgyptianPhone);

export const passwordSchema = z
  .string({ error: 'كلمة المرور مطلوبة' })
  .min(PASSWORD_RULES.min, `كلمة المرور لازم تكون ${PASSWORD_RULES.min} حروف على الأقل`)
  .max(PASSWORD_RULES.max, 'كلمة المرور طويلة جداً')
  .refine((value) => /\p{L}/u.test(value) && /\d/.test(value), 'كلمة المرور لازم تحتوي على حروف وأرقام');

/** At login we only check presence — the rules above may change over time. */
const existingPasswordSchema = z
  .string({ error: 'كلمة المرور مطلوبة' })
  .min(1, 'كلمة المرور مطلوبة')
  .max(PASSWORD_RULES.max, 'كلمة المرور غير صحيحة');

/** Optional free text: sanitized, and '' becomes undefined. */
const optionalText = (max, message) =>
  z
    .string({ error: message })
    .max(max, message)
    .optional()
    .transform((value) => sanitizeText(value) || undefined);

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'معرّف غير صالح');

/**
 * Shape of a voice note (bar heights 0–100) measured while recording, sent as a JSON string
 * in the upload form. Purely cosmetic → anything invalid is simply dropped.
 */
export const voiceWaveformSchema = z
  .preprocess((value) => {
    if (typeof value !== 'string' || value === '') return value;
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }, z.array(z.number().int().min(0).max(100)).max(SUPPORT_LIMITS.maxWaveformBars).optional())
  .catch(undefined);

const ARABIC_THOUSANDS = new RegExp(`[\\s,${String.fromCodePoint(0x66c)}]`, 'g'); // 1,250 / ١٬٢٥٠
const ARABIC_DECIMAL = new RegExp(String.fromCodePoint(0x66b), 'g'); // ١٢٥٠٫٥

/** "1,250.5" / "١٬٢٥٠٫٥" / 1250.5 → 1250.5 ; '' → undefined ; anything else → NaN */
export function parseAmount(value) {
  if (value === '' || value === null || value === undefined) return undefined;
  if (typeof value !== 'string') return value;
  return Number(toLatinDigits(value).replace(ARABIC_THOUSANDS, '').replace(ARABIC_DECIMAL, '.'));
}
const toNumber = parseAmount;
const round2 = (value) => (value == null ? value : Math.round(value * 100) / 100);
const MAX_AMOUNT = 100_000_000;

const amountSchema = (label) =>
  z
    .number({ error: `اكتب ${label} بالأرقام` })
    .min(0, `${label} لازم يكون صفر أو أكتر`)
    .max(MAX_AMOUNT, `${label} كبير جداً`);

const requiredPositiveAmount = (label) =>
  z.preprocess(toNumber, amountSchema(label).gt(0, `${label} لازم يكون أكبر من صفر`)).transform(round2);

const optionalAmount = (label) => z.preprocess(toNumber, amountSchema(label).optional()).transform(round2);

const parseJson = (value) => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const hasAnyValue = (data) => Object.values(data).some((value) => value !== undefined);

/** '' (an emptied input) → undefined, so optional fields can be cleared. */
const emptyToUndefined = (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value);

const unique = (values) => [...new Set(values)];

/* ───────────────────────── tracking (customer site → API) ─────────────────────────
 * Analytics must never block a customer: anything invalid here is silently dropped, never a 422.
 */

const trackingText = (max) =>
  z
    .string()
    .max(500)
    .transform((value) => sanitizeText(value).slice(0, max) || undefined)
    .optional()
    .catch(undefined);

/** Where the visitor came from — see detectTrafficSource(). */
export const trafficSourceSchema = z
  .object({
    channel: z.enum(TRAFFIC_CHANNELS),
    via: z.enum(SOURCE_EVIDENCE_LIST).optional().catch(undefined),
    label: trackingText(60),
    medium: trackingText(60),
    campaign: trackingText(80),
    referrer: trackingText(120),
    /** The first page opened (a path of this site). */
    landing: z
      .string()
      .max(500)
      .regex(/^\/[^\s]*$/)
      .transform((path) => path.slice(0, 200))
      .optional()
      .catch(undefined),
    /** When this source was first seen in the browser (before signing up). */
    at: z.iso.datetime().optional().catch(undefined),
  })
  .optional()
  .catch(undefined);

/** The browser's own description of the device (navigator.userAgentData, Chromium browsers only). */
export const deviceHintsSchema = z
  .object({
    mobile: z.boolean().optional().catch(undefined),
    platform: trackingText(40),
    platformVersion: trackingText(30),
    model: trackingText(80),
    fullVersionList: z
      .array(z.object({ brand: z.string().max(80), version: z.string().max(40) }))
      .max(8)
      .optional()
      .catch(undefined),
  })
  .optional()
  .catch(undefined);

/** POST /presence — sent by a signed-in page: «active» while on screen and in use, «away» when hidden, idle or closed. */
export const presenceBeatSchema = z.strictObject({
  state: z.enum(['active', 'away'], { error: 'حالة غير صالحة' }),
  /** Only with the first beat of a page: where this visit came from, and the device. */
  source: trafficSourceSchema,
  device: deviceHintsSchema,
});

/* ───────────────────────── customers ───────────────────────── */

export const registerSchema = z.strictObject({
  name: nameSchema,
  phone: phoneSchema,
  password: passwordSchema,
  /** Where the customer first came from (kept by the browser since their first visit). */
  source: trafficSourceSchema,
});

export const loginSchema = z.strictObject({
  phone: phoneSchema,
  password: existingPasswordSchema,
});

export const changePasswordSchema = z
  .strictObject({
    currentPassword: existingPasswordSchema,
    newPassword: passwordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    error: 'كلمة المرور الجديدة لازم تكون مختلفة عن الحالية',
    path: ['newPassword'],
  });

/* ───────────────────────── orders ───────────────────────── */

/** A SHEIN link — alone, or with words around it (the app's share message): the link is taken out of it. */
export const productLinkSchema = z
  .string({ error: 'حط لينك المنتج' })
  .trim()
  .min(1, 'حط لينك المنتج أو الباج')
  .max(MAX_LINK_LENGTH * 2, 'اللينك طويل جداً')
  .transform((value, ctx) => {
    const link = firstSheinLink(value);
    if (!link) ctx.addIssue({ code: 'custom', message: 'مفيش لينك من موقع أو تطبيق SHEIN في الكلام ده' });
    return link ?? z.NEVER;
  });

export const productLinksSchema = z
  .array(productLinkSchema, { error: 'حط لينك واحد على الأقل' })
  .min(1, 'حط لينك واحد على الأقل')
  .max(ORDER_LIMITS.maxLinks, `أقصى عدد ${ORDER_LIMITS.maxLinks} لينك في الطلب الواحد`)
  .transform((links) => [...new Set(links)]);

/* ── the shipping address (with every order: all three are required) ── */

export const ADDRESS_MISSING = 'اكتب عنوان الشحن — لو الخانات مش ظاهرة عندك حدّث الصفحة، وطلبك محفوظ ومش هيضيع';

/** One line (the markaz / city): sanitized, line breaks become spaces. */
const oneLine = (value) => sanitizeText(value).replace(/\s*\n\s*/g, ' ');

export const addressSchema = z.strictObject(
  {
    governorate: z.enum(EG_GOVERNORATES, { error: 'اختار المحافظة من القايمة' }),
    area: z
      .string({ error: 'اكتب المركز أو المدينة' })
      .max(ADDRESS_LIMITS.areaMax * 2, `المركز أو المدينة أقصى حد ${ADDRESS_LIMITS.areaMax} حرف`)
      .transform(oneLine)
      .pipe(
        z
          .string()
          .min(1, { error: 'اكتب المركز أو المدينة', abort: true })
          .min(ADDRESS_LIMITS.areaMin, 'اكتب اسم المركز أو المدينة كامل')
          .max(ADDRESS_LIMITS.areaMax, `المركز أو المدينة أقصى حد ${ADDRESS_LIMITS.areaMax} حرف`),
      ),
    details: z
      .string({ error: 'اكتب العنوان بالتفصيل' })
      .max(ADDRESS_LIMITS.detailsMax * 2, `العنوان أقصى حد ${ADDRESS_LIMITS.detailsMax} حرف`)
      .transform(sanitizeText)
      .pipe(
        z
          .string()
          .min(1, { error: 'اكتب العنوان بالتفصيل', abort: true })
          .min(ADDRESS_LIMITS.detailsMin, 'اكتب العنوان بالتفصيل: الشارع ورقم العمارة والدور والشقة')
          .max(ADDRESS_LIMITS.detailsMax, `العنوان أقصى حد ${ADDRESS_LIMITS.detailsMax} حرف`),
      ),
  },
  { error: ADDRESS_MISSING },
);

const qtySchema = (max) =>
  z.preprocess(
    (value) => (value === '' || value === null || value === undefined ? 1 : Number(toLatinDigits(String(value)).trim())),
    z.number({ error: 'الكمية لازم تكون رقم' }).int('الكمية لازم تكون رقم صحيح').min(1, 'أقل كمية 1').max(max, `أقصى كمية ${max}`),
  );

/* ── the order's products, prepared by the team (team only): a link, photos and/or a note each ── */

/** How the team names a photo the customer sent with an order (never its storage id). */
export const REQUEST_PHOTO_REF = /^[\w-]{16}$/;

export const PRODUCT_EMPTY = 'المنتج فاضي — حط لينك أو صورة أو ملاحظة، أو امسحه';

export const orderProductSchema = z
  .strictObject({
    /** A product already saved (keeps who added it); none for a new one. */
    id: objectIdSchema.optional(),
    link: z.preprocess(emptyToUndefined, productLinkSchema.optional()),
    note: optionalText(ORDER_LIMITS.maxProductNoteLength, `الملاحظة أقصى حد ${ORDER_LIMITS.maxProductNoteLength} حرف`),
    qty: qtySchema(ORDER_LIMITS.maxProductQty),
    /** Each one: a photo the product already has, or a photo just uploaded (POST /admin/uploads). */
    images: z
      .array(objectIdSchema, { error: 'صور غير صالحة' })
      .max(ORDER_LIMITS.maxProductImages, `أقصى عدد ${ORDER_LIMITS.maxProductImages} صور للمنتج الواحد`)
      .default([])
      .transform(unique),
    /** The customer's photo the product was made from (it shows what to buy). */
    photo: z.string().regex(REQUEST_PHOTO_REF, 'صورة غير صالحة').optional(),
  })
  .refine((product) => Boolean(product.link || product.note || product.images.length || product.photo), { error: PRODUCT_EMPTY, path: ['link'] });

/**
 * PATCH /admin/orders/:id/request-images/:ref — a photo the customer sent becomes a product of the split, with the
 * SHEIN link of the product it shows (from the bag) — or leaves it (link: null). Team only.
 */
export const requestImageLinkSchema = z.strictObject({
  link: z.preprocess((value) => (value === '' ? null : value), productLinkSchema.nullable()),
});

/**
 * PUT /admin/orders/:id/products — the whole list, as the editor shows it. `rev` is the version the editor started
 * from: if someone saved in between, nothing is overwritten (409 — refresh and edit the latest list).
 */
export const orderProductsSchema = z.strictObject({
  rev: z.number({ error: 'حدّث الصفحة وجرب تاني' }).int().min(0),
  products: z
    .array(orderProductSchema, { error: 'منتجات غير صالحة' })
    .max(ORDER_LIMITS.maxProducts, `أقصى عدد ${ORDER_LIMITS.maxProducts} منتج في الطلب`)
    .superRefine((products, ctx) => {
      const ids = new Set();
      const images = new Set();
      const photos = new Set();
      let total = 0;
      products.forEach((product, index) => {
        if (product.id && ids.has(product.id)) ctx.addIssue({ code: 'custom', path: [index, 'id'], message: 'منتج متكرر — حدّث الصفحة وجرب تاني' });
        if (product.id) ids.add(product.id);
        if (product.photo && photos.has(product.photo)) ctx.addIssue({ code: 'custom', path: [index, 'photo'], message: 'صورة العميل دي متربطة بمنتج تاني' });
        if (product.photo) photos.add(product.photo);
        product.images.forEach((id, i) => {
          if (images.has(id)) ctx.addIssue({ code: 'custom', path: [index, 'images', i], message: 'الصورة دي موجودة في منتج تاني' });
          images.add(id);
        });
        total += product.images.length;
      });
      if (total > ORDER_LIMITS.maxProductImagesTotal) {
        ctx.addIssue({ code: 'custom', path: [], message: `أقصى عدد ${ORDER_LIMITS.maxProductImagesTotal} صورة لمنتجات الطلب كلها` });
      }
    }),
});

/** POST /admin/uploads — one photo the team adds while preparing products (multipart: the file is `file`). */
export const staffUploadSchema = z.strictObject({
  purpose: z.enum(STAFF_UPLOADS.purposes, { error: 'نوع الملف غير معروف' }),
});

export const orderNoteSchema = optionalText(
  ORDER_LIMITS.maxNoteLength,
  `الملاحظات أقصى حد ${ORDER_LIMITS.maxNoteLength} حرف`,
);

/**
 * The page as it was before one free text box (a list of links + notes, the receipt sent as the file): a page
 * opened before the update can still send its order. POST /orders, multipart.
 */
export const legacyCreateOrderSchema = z.strictObject({
  links: z.preprocess(parseJson, productLinksSchema),
  note: orderNoteSchema,
  address: z.preprocess(parseJson, addressSchema),
});

/** What the customer writes with an order: the bag / product links, and under them what they want. */
export const orderDetailsSchema = optionalText(ORDER_LIMITS.maxDetailsLength, `الكلام أقصى حد ${ORDER_LIMITS.maxDetailsLength} حرف`);

export const ORDER_NEEDS_PRODUCTS = 'حط لينك الباج أو المنتجات من SHEIN — أو ضيف صور للمنتجات أو فويس — عشان نعرف إنت طالب إيه';

/**
 * Why an order can't tell the team what to buy yet (null = it can): it needs a SHEIN link, a photo or a voice note.
 * The page checks it as the customer types; the API with the same words.
 */
export function orderRequestProblem({ details, images = 0, voice = false }) {
  const { shein } = findOrderLinks(details);
  if (shein.length > ORDER_LIMITS.maxLinks) return `أقصى عدد ${ORDER_LIMITS.maxLinks} لينك في الطلب الواحد — ابعت الباقي في طلب تاني`;
  if (!shein.length && !images && !voice) return ORDER_NEEDS_PRODUCTS;
  return null;
}

const uploadIdSchema = (message) => z.string({ error: message }).regex(/^[a-f\d]{24}$/i, message);

/**
 * POST /orders (JSON). The files were already uploaded one by one while the page was filled (POST /orders/uploads)
 * — the order names them. `draftId` is made by the page: sending the same order twice (a double tap, or again
 * after the answer got lost on a weak network) returns the order already made instead of a second one.
 */
export const createOrderSchema = z
  .strictObject({
    draftId: z.string({ error: 'حدّث الصفحة وجرب تاني' }).regex(/^[A-Za-z0-9_-]{8,64}$/, 'حدّث الصفحة وجرب تاني'),
    receipt: uploadIdSchema('ارفع صورة وصل الدفع'),
    details: orderDetailsSchema,
    images: z
      .array(uploadIdSchema('صورة غير صالحة'), { error: 'صور غير صالحة' })
      .max(ORDER_LIMITS.maxRequestImages, `أقصى عدد ${ORDER_LIMITS.maxRequestImages} صور في الطلب`)
      .transform((ids) => [...new Set(ids)])
      .default([]),
    voice: uploadIdSchema('الفويس غير صالح').optional(),
    address: addressSchema,
  })
  .superRefine((order, ctx) => {
    const problem = orderRequestProblem({ details: order.details, images: order.images.length, voice: Boolean(order.voice) });
    if (problem) ctx.addIssue({ code: 'custom', path: ['details'], message: problem });
  });

/* ── the customer changes their order after sending it (see canCustomerEditRequest / canCustomerEditAddress) ── */

/** PATCH /orders/:id/request — the links and what they want under them (the photos and voice note stay). */
export const editOrderRequestSchema = z.strictObject({ details: orderDetailsSchema });

/** PATCH /orders/:id/address — where to ship it. */
export const editOrderAddressSchema = z.strictObject({ address: addressSchema });

/** POST /orders/uploads — one file of an order being prepared (multipart: the file is `file`). */
export const orderUploadSchema = z.strictObject({
  purpose: z.enum(ORDER_UPLOADS.purposes, { error: 'نوع الملف غير معروف' }),
  waveform: voiceWaveformSchema,
});

/* ───────────────────────── admin ───────────────────────── */

export const usernameSchema = z
  .string({ error: 'اسم المستخدم مطلوب' })
  .trim()
  .toLowerCase()
  .min(3, 'اسم المستخدم 3 حروف على الأقل')
  .max(30, 'اسم المستخدم أقصى حد 30 حرف')
  .regex(/^[a-z0-9._-]+$/, 'اسم المستخدم: حروف إنجليزي وأرقام و . _ - فقط');

export const adminLoginSchema = z.strictObject({
  username: z.string({ error: 'اسم المستخدم مطلوب' }).trim().toLowerCase().min(1, 'اسم المستخدم مطلوب').max(30, 'اسم المستخدم غير صحيح'),
  password: existingPasswordSchema,
});

export const rolesSchema = z
  .array(z.enum(ROLE_LIST, { error: 'دور غير صالح' }), { error: 'اختار دور واحد على الأقل' })
  .min(1, 'اختار دور واحد على الأقل')
  .transform((roles) => [...new Set(roles)]);

export const createAdminSchema = z.strictObject({
  name: nameSchema,
  username: usernameSchema,
  password: passwordSchema,
  roles: rolesSchema,
});

export const updateAdminSchema = z
  .strictObject({
    name: nameSchema.optional(),
    roles: rolesSchema.optional(),
    isActive: z.boolean().optional(),
    password: passwordSchema.optional(),
  })
  .refine(hasAnyValue, { error: 'مفيش تعديلات' });

export const updateCustomerSchema = z.strictObject({
  isActive: z.boolean({ error: 'قيمة غير صالحة' }),
});

/**
 * The payment reviewer confirms the money arrived: the amount received (EGP), and the order's price on SHEIN in
 * Saudi riyals (optional — it can be written later).
 */
export const verifyPaymentSchema = z.strictObject({
  receivedAmount: requiredPositiveAmount('المبلغ الواصل'),
  orderPriceSar: optionalAmount('سعر الأوردر'),
});

export const updatePaymentSchema = z
  .strictObject({
    receivedAmount: optionalAmount('المبلغ الواصل').refine((v) => v === undefined || v > 0, 'المبلغ الواصل لازم يكون أكبر من صفر'),
    orderPriceSar: optionalAmount('سعر الأوردر'),
  })
  .refine(hasAnyValue, { error: 'اكتب المبلغ الواصل أو سعر الأوردر' });

export const rejectPaymentSchema = z.strictObject({
  reason: z
    .string({ error: 'اكتب سبب الرفض' })
    .trim()
    .min(3, 'اكتب سبب واضح للرفض')
    .max(300, 'السبب أقصى حد 300 حرف')
    .transform(sanitizeText),
});

export const updateStatusSchema = z.strictObject({
  status: z.enum(SIMPLE_STATUS_TARGETS, { error: 'حالة غير صالحة' }),
  note: optionalText(300, 'الملاحظة أقصى حد 300 حرف'),
});

export const sortOrderSchema = z.strictObject({
  note: optionalText(300, 'الملاحظة أقصى حد 300 حرف'),
});

/** The same step for many orders at once (e.g. the shipping desk: everything picked up by the courier today). */
export const bulkStatusSchema = z.strictObject({
  ids: z
    .array(objectIdSchema, { error: 'اختار الطلبات' })
    .min(1, 'اختار طلب واحد على الأقل')
    .max(ORDER_LIMITS.maxBulk, `أقصى عدد ${ORDER_LIMITS.maxBulk} طلب في المرة الواحدة`)
    .transform(unique),
  status: z.enum(SIMPLE_STATUS_TARGETS, { error: 'حالة غير صالحة' }),
  note: optionalText(300, 'الملاحظة أقصى حد 300 حرف'),
});

/* ───────────────────────── GSH (batches.js) ───────────────────────── */

export const gshNumberSchema = z
  .string({ error: 'اكتب رقم الـ GSH' })
  .trim()
  .min(1, { error: 'اكتب رقم الـ GSH', abort: true })
  .max(GSH.numberMaxLength + 20, { error: 'رقم الـ GSH طويل جداً', abort: true })
  .refine((value) => normalizeGshNumber(value) !== null, 'رقم الـ GSH غير صحيح — حروف إنجليزي وأرقام بس، زي GSH5Y8K20000ABC')
  .transform(normalizeGshNumber);

/**
 * The SHEIN order numbers of one GSH (SHEIN sometimes splits one purchase into several): a list, or one text with
 * several numbers (one per line / separated by spaces). Empty boxes are skipped, each number is kept once.
 */
export const gshNumbersSchema = z.preprocess(
  (value) => (Array.isArray(value) ? value.flatMap(splitGshNumbers) : typeof value === 'string' ? splitGshNumbers(value) : value),
  z
    .array(gshNumberSchema, { error: 'اكتب رقم الـ GSH' })
    .min(1, 'اكتب رقم الـ GSH')
    .max(GSH.maxNumbers, `أقصى عدد ${GSH.maxNumbers} أرقام GSH في نفس الأوردر`)
    .transform(unique),
);

const batchOrderIdsSchema = z
  .array(objectIdSchema, { error: 'اختار الطلبات' })
  .min(1, 'اختار طلب واحد على الأقل')
  .max(GSH.maxOrders, `أقصى عدد ${GSH.maxOrders} طلب في الـ GSH الواحدة`)
  .transform(unique);

const optionalCount = (label, max) =>
  z.preprocess(
    parseAmount,
    z
      .number({ error: `اكتب ${label} بالأرقام` })
      .int(`${label} لازم يكون رقم صحيح`)
      .min(0, `${label} لازم يكون صفر أو أكتر`)
      .max(max, `${label} كبير جداً`)
      .optional(),
  );

/**
 * A GSH's details — always sent together by the form: a field left empty is cleared.
 *   numbers — the SHEIN order numbers (the first one is the GSH's main number)
 */
export const batchDetailsSchema = z.strictObject({
  numbers: gshNumbersSchema,
  shippingMethod: z.preprocess(emptyToUndefined, z.enum(SHIPPING_METHOD_LIST, { error: 'اختار بري أو بحري' }).optional()),
  note: optionalText(GSH.maxNoteLength, `الملاحظة أقصى حد ${GSH.maxNoteLength} حرف`),
  pieces: optionalCount('عدد القطع', GSH.maxPieces),
  amountPaid: optionalAmount('المدفوع'),
  amountRemaining: optionalAmount('الباقي'),
});

/** POST /admin/batches — a new GSH made of paid orders (they move to «اتطلب من شين»). */
export const createBatchSchema = batchDetailsSchema.extend({ orderIds: batchOrderIdsSchema });

/** POST /admin/batches/:id/orders — more paid orders into a GSH that hasn't arrived yet. */
export const batchOrdersSchema = z.strictObject({ orderIds: batchOrderIdsSchema });

export const batchTrackingSchema = z.strictObject({
  number: z
    .string({ error: 'اكتب رقم التراك' })
    .max(GSH.trackingMaxLength * 2, `رقم التراك أقصى حد ${GSH.trackingMaxLength} حرف`)
    .transform((value) => toLatinDigits(oneLine(value)))
    .pipe(
      z
        .string()
        .min(1, { error: 'اكتب رقم التراك', abort: true })
        .min(GSH.trackingMinLength, 'رقم التراك قصير جداً')
        .max(GSH.trackingMaxLength, `رقم التراك أقصى حد ${GSH.trackingMaxLength} حرف`),
    ),
  note: optionalText(GSH.maxTrackingNoteLength, `الملاحظة أقصى حد ${GSH.maxTrackingNoteLength} حرف`),
});

/** The shipping team's own reference of a shipment: the courier's number, a note (team only — never the customer's). */
export const shipmentInfoSchema = z.strictObject({
  reference: optionalText(100, 'رقم الشحنة أقصى حد 100 حرف'),
  note: optionalText(300, 'الملاحظة أقصى حد 300 حرف'),
});

/** The bag reached the warehouse: its orders move to «وصل المخزن». */
export const batchArrivalSchema = z.strictObject({
  note: optionalText(300, 'الملاحظة أقصى حد 300 حرف'),
});

/* ───────────────────────── support ───────────────────────── */

/**
 * Text of a support message. Optional because a message can be only a photo or a voice
 * note — the API then checks that SOMETHING was sent (text, photo or voice).
 */
export const supportMessageSchema = z
  .string({ error: 'اكتب رسالتك' })
  .max(SUPPORT_LIMITS.maxMessageLength, `الرسالة أقصى حد ${SUPPORT_LIMITS.maxMessageLength} حرف`)
  .optional()
  .transform((text) => sanitizeText(text) || undefined);

export const createTicketSchema = z.strictObject({
  topic: z.enum(SUPPORT_TOPIC_LIST, { error: 'اختار موضوع الرسالة' }),
  orderId: z.preprocess((value) => (value === '' || value === null ? undefined : value), objectIdSchema.optional()),
  message: supportMessageSchema,
  waveform: voiceWaveformSchema,
});

export const ticketReplySchema = z.strictObject({ message: supportMessageSchema, waveform: voiceWaveformSchema });

/* ───────────────────────── site settings (owner) ───────────────────────── */

const emptyToClear = (schema) => z.union([z.literal(''), schema]);

export const settingsSchema = z
  .strictObject({
    supportWhatsapp: emptyToClear(phoneSchema).optional(),
    supportInstagram: emptyToClear(
      z
        .string()
        .trim()
        .max(300, 'اللينك طويل جداً')
        .refine((value) => {
          try {
            return new URL(value).protocol === 'https:';
          } catch {
            return false;
          }
        }, 'اكتب لينك كامل يبدأ بـ https://'),
    ).optional(),
    autoReplyEnabled: z.boolean({ error: 'قيمة غير صالحة' }).optional(),
    autoReplyMessage: z
      .string({ error: 'اكتب رسالة الرد التلقائي' })
      .max(SUPPORT_LIMITS.maxAutoReplyLength, `الرسالة أقصى حد ${SUPPORT_LIMITS.maxAutoReplyLength} حرف`)
      .optional()
      .transform((text) => (text === undefined ? undefined : sanitizeText(text))),
  })
  .refine(hasAnyValue, { error: 'مفيش تعديلات' });

export const updateTicketSchema = z.strictObject({
  status: z.enum(['open', 'closed'], { error: 'حالة غير صالحة' }),
});
