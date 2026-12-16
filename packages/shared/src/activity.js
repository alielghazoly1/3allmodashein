import { ORDER_STATUS } from './orderStatus.js';

/**
 * Activity log — every action a team member takes is recorded with their name.
 * Shown as "<label> · بواسطة <name>" (e.g. "تأكيد الدفع — 3M-K7Q2M9 · بواسطة مريم").
 */
export const ACTIVITY = Object.freeze({
  PAYMENT_VERIFIED: 'order.payment_verified',
  PAYMENT_REJECTED: 'order.payment_rejected',
  PAYMENT_UPDATED: 'order.payment_updated',
  ORDER_PRICED: 'order.priced',
  ORDER_EDITED: 'order.edited',
  ORDER_EDIT_REVERTED: 'order.edit_reverted',
  // the product split was removed (pricing and a count instead): its actions are kept to read older log entries
  LINK_SPLIT: 'order.link_split',
  LINK_UNSPLIT: 'order.link_unsplit',
  PRODUCTS_UPDATED: 'order.products_updated',
  // «تأكيد التقسيم» was its own step for a while (removed): kept to read older log entries
  SPLIT_CONFIRMED: 'order.split_confirmed',
  SPLIT_UNCONFIRMED: 'order.split_unconfirmed',
  ORDER_ORDERED: 'order.ordered',
  ORDER_UNBATCHED: 'order.unbatched',
  ORDER_ARRIVED: 'order.arrived',
  ORDER_SORTED: 'order.sorted',
  ORDER_SHIPPED: 'order.shipped',
  ORDER_DELIVERED: 'order.delivered',
  WAYBILL_ADDED: 'order.waybill_added',
  WAYBILL_REMOVED: 'order.waybill_removed',
  SHIPMENT_UPDATED: 'order.shipment_updated',
  SHORTAGE_ADDED: 'order.shortage_added',
  SHORTAGE_RESOLVED: 'order.shortage_resolved',
  SHORTAGE_REOPENED: 'order.shortage_reopened',
  SHORTAGE_REMOVED: 'order.shortage_removed',
  PHOTO_LINKED: 'order.photo_linked',
  BATCH_CREATED: 'batch.created',
  BATCH_UPDATED: 'batch.updated',
  BATCH_ORDERS_ADDED: 'batch.orders_added',
  BATCH_TRACKING: 'batch.tracking',
  BATCH_IN_SAUDI: 'batch.in_saudi',
  BATCH_ARRIVED: 'batch.arrived',
  BATCH_DELETED: 'batch.deleted',
  GIFT_CARD_REVEALED: 'batch.card_revealed',
  TICKET_REPLIED: 'ticket.replied',
  TICKET_CLOSED: 'ticket.closed',
  TICKET_REOPENED: 'ticket.reopened',
  CUSTOMER_DISABLED: 'customer.disabled',
  CUSTOMER_ENABLED: 'customer.enabled',
  CUSTOMER_PASSWORD_RESET: 'customer.password_reset',
  MEMBER_CREATED: 'team.member_created',
  MEMBER_UPDATED: 'team.member_updated',
  MEMBER_DISABLED: 'team.member_disabled',
  MEMBER_ENABLED: 'team.member_enabled',
  SETTINGS_UPDATED: 'settings.updated',
  TWO_FACTOR_ENABLED: 'team.two_factor_enabled',
  TWO_FACTOR_DISABLED: 'team.two_factor_disabled',
  DATA_RESET: 'settings.data_reset',
});

/** label — what was done (gender-neutral); tone — color of the icon; group — filter tab. */
export const ACTIVITY_META = Object.freeze({
  [ACTIVITY.PAYMENT_VERIFIED]: { label: 'تأكيد الدفع', tone: 'teal', group: 'orders' },
  [ACTIVITY.PAYMENT_REJECTED]: { label: 'رفض الوصل', tone: 'rose', group: 'orders' },
  [ACTIVITY.PAYMENT_UPDATED]: { label: 'تعديل مبالغ الطلب', tone: 'amber', group: 'orders' },
  [ACTIVITY.LINK_SPLIT]: { label: 'تقسيم لينك لمنتجات', tone: 'violet', group: 'orders' },
  [ACTIVITY.LINK_UNSPLIT]: { label: 'إلغاء تقسيم لينك', tone: 'gray', group: 'orders' },
  [ACTIVITY.PRODUCTS_UPDATED]: { label: 'تجهيز منتجات الطلب', tone: 'violet', group: 'orders' },
  [ACTIVITY.ORDER_ORDERED]: { label: 'طلب الأوردر من شي إن (GSH)', tone: 'fuchsia', group: 'orders' },
  [ACTIVITY.ORDER_UNBATCHED]: { label: 'شيل الطلب من GSH', tone: 'gray', group: 'orders' },
  [ACTIVITY.ORDER_ARRIVED]: { label: 'استلام الطلب في المخزن', tone: 'indigo', group: 'orders' },
  [ACTIVITY.ORDER_SORTED]: { label: 'فرز الطلب', tone: 'violet', group: 'orders' },
  [ACTIVITY.ORDER_SHIPPED]: { label: 'تسليم الطلب لشركة الشحن', tone: 'sky', group: 'orders' },
  [ACTIVITY.ORDER_DELIVERED]: { label: 'تأكيد توصيل الطلب للعميل', tone: 'emerald', group: 'orders' },
  [ACTIVITY.WAYBILL_ADDED]: { label: 'إضافة بوليصة الشحن', tone: 'sky', group: 'orders' },
  [ACTIVITY.WAYBILL_REMOVED]: { label: 'حذف بوليصة الشحن', tone: 'gray', group: 'orders' },
  [ACTIVITY.SHIPMENT_UPDATED]: { label: 'رقم أو ملاحظة الشحن', tone: 'sky', group: 'orders' },
  [ACTIVITY.ORDER_PRICED]: { label: 'تسعير الطلب (السعر بالريال وسعر الريال)', tone: 'violet', group: 'orders' },
  [ACTIVITY.ORDER_EDITED]: { label: 'تعديل طلب العميل', tone: 'amber', group: 'orders' },
  [ACTIVITY.ORDER_EDIT_REVERTED]: { label: 'رجوع عن تعديل في طلب العميل', tone: 'gray', group: 'orders' },
  [ACTIVITY.SPLIT_CONFIRMED]: { label: 'تأكيد تقسيم المنتجات', tone: 'emerald', group: 'orders' },
  [ACTIVITY.SPLIT_UNCONFIRMED]: { label: 'إلغاء تأكيد التقسيم', tone: 'gray', group: 'orders' },
  [ACTIVITY.SHORTAGE_ADDED]: { label: 'تسجيل نقص في الطلب', tone: 'rose', group: 'orders' },
  [ACTIVITY.SHORTAGE_RESOLVED]: { label: 'حل نقص في الطلب', tone: 'emerald', group: 'orders' },
  [ACTIVITY.SHORTAGE_REOPENED]: { label: 'فتح نقص تاني', tone: 'amber', group: 'orders' },
  [ACTIVITY.SHORTAGE_REMOVED]: { label: 'مسح نقص اتسجل بالغلط', tone: 'gray', group: 'orders' },
  [ACTIVITY.PHOTO_LINKED]: { label: 'لينك منتج على صورة العميل', tone: 'violet', group: 'orders' },
  [ACTIVITY.BATCH_CREATED]: { label: 'عمل GSH جديد', tone: 'fuchsia', group: 'batches' },
  [ACTIVITY.BATCH_UPDATED]: { label: 'تعديل بيانات GSH', tone: 'amber', group: 'batches' },
  [ACTIVITY.BATCH_ORDERS_ADDED]: { label: 'إضافة طلبات لـ GSH', tone: 'fuchsia', group: 'batches' },
  [ACTIVITY.BATCH_TRACKING]: { label: 'تراك GSH', tone: 'sky', group: 'batches' },
  [ACTIVITY.BATCH_IN_SAUDI]: { label: 'وصول باج GSH للسعودية', tone: 'violet', group: 'batches' },
  [ACTIVITY.BATCH_ARRIVED]: { label: 'وصول باج GSH للمخزن', tone: 'indigo', group: 'batches' },
  [ACTIVITY.BATCH_DELETED]: { label: 'حذف GSH', tone: 'rose', group: 'batches' },
  [ACTIVITY.GIFT_CARD_REVEALED]: { label: 'إظهار رقم بطاقة هدية', tone: 'amber', group: 'batches' },
  [ACTIVITY.TICKET_REPLIED]: { label: 'الرد على العميل', tone: 'emerald', group: 'support' },
  [ACTIVITY.TICKET_CLOSED]: { label: 'قفل محادثة الدعم', tone: 'gray', group: 'support' },
  [ACTIVITY.TICKET_REOPENED]: { label: 'فتح محادثة الدعم تاني', tone: 'amber', group: 'support' },
  [ACTIVITY.CUSTOMER_DISABLED]: { label: 'إيقاف حساب العميل', tone: 'rose', group: 'customers' },
  [ACTIVITY.CUSTOMER_ENABLED]: { label: 'تفعيل حساب العميل', tone: 'emerald', group: 'customers' },
  [ACTIVITY.CUSTOMER_PASSWORD_RESET]: { label: 'كلمة مرور مؤقتة للعميل', tone: 'amber', group: 'customers' },
  [ACTIVITY.MEMBER_CREATED]: { label: 'إضافة عضو للفريق', tone: 'emerald', group: 'team' },
  [ACTIVITY.MEMBER_UPDATED]: { label: 'تعديل بيانات عضو في الفريق', tone: 'amber', group: 'team' },
  [ACTIVITY.MEMBER_DISABLED]: { label: 'إيقاف حساب عضو في الفريق', tone: 'rose', group: 'team' },
  [ACTIVITY.MEMBER_ENABLED]: { label: 'تفعيل حساب عضو في الفريق', tone: 'emerald', group: 'team' },
  [ACTIVITY.SETTINGS_UPDATED]: { label: 'تعديل إعدادات الموقع', tone: 'gray', group: 'settings' },
  [ACTIVITY.TWO_FACTOR_ENABLED]: { label: 'تفعيل Google Authenticator', tone: 'emerald', group: 'settings' },
  [ACTIVITY.TWO_FACTOR_DISABLED]: { label: 'إلغاء Google Authenticator', tone: 'amber', group: 'settings' },
  [ACTIVITY.DATA_RESET]: { label: 'مسح بيانات التجربة', tone: 'rose', group: 'settings' },
});

export const ACTIVITY_LIST = Object.freeze(Object.values(ACTIVITY));

/** The action recorded when a team member moves an order to a status (who verified, who sorted…). */
export const STATUS_ACTIVITY = Object.freeze({
  [ORDER_STATUS.PAYMENT_VERIFIED]: ACTIVITY.PAYMENT_VERIFIED,
  [ORDER_STATUS.PRICED]: ACTIVITY.ORDER_PRICED,
  [ORDER_STATUS.REJECTED]: ACTIVITY.PAYMENT_REJECTED,
  [ORDER_STATUS.ORDERED]: ACTIVITY.ORDER_ORDERED,
  [ORDER_STATUS.IN_WAREHOUSE]: ACTIVITY.ORDER_ARRIVED,
  [ORDER_STATUS.SORTED]: ACTIVITY.ORDER_SORTED,
  [ORDER_STATUS.SHIPPING]: ACTIVITY.ORDER_SHIPPED,
  [ORDER_STATUS.DELIVERED]: ACTIVITY.ORDER_DELIVERED,
});

export const ACTIVITY_GROUPS = Object.freeze({
  orders: 'الطلبات',
  batches: 'GSH والتراك',
  support: 'الدعم',
  customers: 'العملاء',
  team: 'الفريق',
  settings: 'الإعدادات',
});

export const ACTIVITY_GROUP_LIST = Object.freeze(Object.keys(ACTIVITY_GROUPS));

/** Every action of one group (filtering the log). */
export const activitiesOfGroup = (group) => ACTIVITY_LIST.filter((action) => ACTIVITY_META[action].group === group);

/** Readable names of a GSH's details (the log says which ones changed — never the amounts nor the cards themselves). */
export const BATCH_FIELD_LABELS = Object.freeze({
  purchases: 'أرقام الـ GSH ومبالغها وبطايقها',
  numbers: 'أرقام الـ GSH',
  shippingMethod: 'نوع الشحن',
  note: 'الملاحظة',
  pieces: 'عدد القطع',
  amountPaid: 'المدفوع',
  amountRemaining: 'الباقي',
});

/** Readable names of the site settings (the log says which ones changed). */
export const SETTINGS_LABELS = Object.freeze({
  supportWhatsapp: 'رقم واتساب خدمة العملاء',
  supportInstagram: 'لينك إنستجرام',
  autoReplyEnabled: 'تشغيل الرد التلقائي',
  autoReplyMessage: 'رسالة الرد التلقائي',
  sarRate: 'سعر الريال السعودي',
  depositPlans: 'خطط الديبوزيت وسعر الريال',
  sheinApiKey: 'مفتاح خدمة شي إن القديمة', // entries logged before crawlora
  crawloraApiKey: 'مفتاح خدمة شي إن السريعة (Crawlora)',
});
