import { customerStatus } from '@3allmoda/shared';
import { audioUrl, imageUrl } from '../services/storage.js';

/** What leaves the server for support conversations (customer vs team views). */

const idOf = (value) => (value ? String(value._id ?? value) : null);
const firstName = (name) => String(name ?? '').trim().split(/\s+/)[0] || null;
const orderRef = (order) => (order?.code ? { id: idOf(order), code: order.code, status: order.status ?? null } : null);
/** The customer sees their order's status without the team's GSH step. */
const customerOrderRef = (order) => (order?.code ? { ...orderRef(order), status: order.status ? customerStatus(order.status) : null } : null);

const toAttachment = (attachment) =>
  attachment.kind === 'audio'
    ? { kind: 'audio', url: audioUrl(attachment), duration: attachment.duration ?? null, waveform: attachment.waveform ?? null }
    : {
        kind: 'image',
        url: imageUrl(attachment, 'full'),
        thumbUrl: imageUrl(attachment, 'thumb'),
        width: attachment.width ?? null,
        height: attachment.height ?? null,
      };

/** One-line summary of the last message (lists and notifications). */
function preview(message) {
  if (!message) return '';
  if (message.body) return message.body.length > 140 ? `${message.body.slice(0, 140)}…` : message.body;
  const kinds = (message.attachments ?? []).map((a) => a.kind);
  if (kinds.includes('audio')) return '🎤 رسالة صوتية';
  if (kinds.includes('image')) return kinds.length > 1 ? `📷 ${kinds.length} صور` : '📷 صورة';
  return '';
}

/** Ignore automatic messages when showing "who wrote last". */
const lastHumanMessage = (messages = []) => [...messages].reverse().find((m) => m.author !== 'system') ?? messages.at(-1);

const toMessage = (message, staffName) => ({
  id: idOf(message),
  author: message.author,
  staffName: message.author === 'staff' ? staffName(message.staff?.name) : null,
  body: message.body ?? '',
  attachments: (message.attachments ?? []).map(toAttachment),
  at: message.at,
});

/* ───────────── customer ───────────── */

export const toCustomerTicketRow = (ticket) => {
  const last = lastHumanMessage(ticket.messages);
  return {
    id: idOf(ticket),
    code: ticket.code,
    topic: ticket.topic,
    status: ticket.status,
    order: customerOrderRef(ticket.order),
    unread: ticket.customerUnread ?? 0,
    preview: preview(last),
    lastAuthor: last?.author ?? null,
    lastMessageAt: ticket.lastMessageAt,
    createdAt: ticket.createdAt,
  };
};

// customers see the first name of the team member who answered ("مريم من فريق الدعم")
export const toCustomerTicket = (ticket) => ({
  ...toCustomerTicketRow(ticket),
  messages: (ticket.messages ?? []).map((message) => toMessage(message, firstName)),
});

/* ───────────── team ───────────── */

/** Conversations opened before `waitingSince` existed fall back to their last message (the customer's, while open). */
export const waitingSince = (ticket) => (ticket.status === 'open' ? (ticket.waitingSince ?? ticket.lastMessageAt ?? null) : null);

const customerRef = (customer) =>
  customer?.name ? { id: idOf(customer), name: customer.name, phone: customer.phone } : { id: idOf(customer) };

export const toAdminTicketRow = (ticket) => {
  const last = lastHumanMessage(ticket.messages);
  return {
    id: idOf(ticket),
    code: ticket.code,
    topic: ticket.topic,
    status: ticket.status,
    customer: customerRef(ticket.customer),
    order: orderRef(ticket.order),
    preview: preview(last),
    lastAuthor: last?.author ?? null,
    /** Name of the team member who sent the last message (when the list populates it). */
    lastStaff: last?.author === 'staff' ? (last.staff?.name ?? null) : null,
    lastMessageAt: ticket.lastMessageAt,
    /** Since when the customer waits for the team's reply (null once answered or closed) — «متأخرة» after SUPPORT_LATE_AFTER_HOURS. */
    waitingSince: waitingSince(ticket),
    createdAt: ticket.createdAt,
  };
};

export const toAdminTicket = (ticket) => ({
  ...toAdminTicketRow(ticket),
  messages: (ticket.messages ?? []).map((message) => toMessage(message, (name) => name ?? null)),
});
