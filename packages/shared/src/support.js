/** Customer support conversations (shared by the API and both apps). */

export const SUPPORT_TOPICS = Object.freeze({
  order: { label: 'استفسار عن طلب', hint: 'وصل لحد فين، المقاسات، التعديل…' },
  payment: { label: 'الدفع أو الوصل', hint: 'رفع الوصل، المبلغ، الرفض…' },
  website: { label: 'مشكلة في الموقع', hint: 'حاجة مش شغالة أو رسالة خطأ' },
  other: { label: 'حاجة تانية', hint: 'أي سؤال أو اقتراح' },
});

export const SUPPORT_TOPIC_LIST = Object.freeze(Object.keys(SUPPORT_TOPICS));

/**
 * open     — waiting for the team
 * answered — the team replied, waiting for the customer
 * closed   — solved (a new customer message re-opens it)
 */
export const SUPPORT_STATUS = Object.freeze({
  open: { label: 'مستنية رد الفريق', adminLabel: 'مستنية رد', tone: 'amber' },
  answered: { label: 'الفريق رد عليك', adminLabel: 'تم الرد', tone: 'emerald' },
  closed: { label: 'مقفولة', adminLabel: 'مقفولة', tone: 'gray' },
});

export const SUPPORT_STATUS_LIST = Object.freeze(Object.keys(SUPPORT_STATUS));

/** Ticket codes look like S-K7Q2M9. */
export const TICKET_CODE_PREFIX = 'S-';

/** Sent automatically once, right after the customer's first message in a conversation. */
export const DEFAULT_AUTO_REPLY =
  'أهلاً بيك 👋 وصلتنا رسالتك، وفريق خدمة العملاء هيرد على حضرتك في أقرب وقت. ولو حابب تكلمنا على واتساب على طول، تقدر تضغط على زرار واتساب.';

