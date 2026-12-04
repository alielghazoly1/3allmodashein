import { z } from 'zod';
import { ACTIVITY, SUPPORT_STATUS_LIST, objectIdSchema } from '@3allmoda/shared';
import { SupportTicket } from '../../../models/SupportTicket.js';
import { Customer } from '../../../models/Customer.js';
import { ApiError } from '../../../core/ApiError.js';
import { cursorPage, cursorQuery, cursorResponse, searchQuery } from '../../../core/http.js';
import { customerSearchFilter } from '../../../services/search.js';
import { deleteMedia } from '../../../services/storage.js';
import { logActivity } from '../../../services/activity.js';
import { countByStatus } from '../../../services/counts.js';
import { toAdminTicket, toAdminTicketRow } from '../../../serializers/support.serializer.js';
import { assertHasContent, buildMessage, normalizeTicketCode, storeAttachments } from '../../support/support.service.js';
import { LIST_PROJECTION } from '../../support/support.controller.js';

export const ticketsQuery = cursorQuery.extend({
  status: z.enum(SUPPORT_STATUS_LIST).optional().catch(undefined),
  customer: objectIdSchema.optional().catch(undefined),
  order: objectIdSchema.optional().catch(undefined),
  q: searchQuery,
});

const ADMIN_POPULATE = [
  { path: 'customer', select: 'name phone' },
  { path: 'order', select: 'code status' },
  { path: 'messages.staff', select: 'name' },
];

const notFound = () => ApiError.notFound('المحادثة دي مش موجودة');

async function sendTicket(res, id) {
  const ticket = await SupportTicket.findById(id).populate(ADMIN_POPULATE).lean();
  if (!ticket) throw notFound();
  res.json({ ticket: toAdminTicket(ticket) });
}

export async function listTickets(req, res) {
  const { cursor, limit, status, customer, order, q } = req.validated.query;
  const filter = { ...(status && { status }), ...(customer && { customer }), ...(order && { order }) };

  if (q) {
    const code = normalizeTicketCode(q);
    if (code) filter.code = code;
    else {
      const customers = await Customer.find(customerSearchFilter(q)).select('_id').limit(500).lean();
      filter.customer = { $in: customers.map((c) => c._id) };
    }
  }

  const page = await cursorPage(SupportTicket, {
    filter,
    sortField: 'lastMessageAt',
    // waiting conversations: oldest first (first come, first served); others: newest first
    direction: status === 'open' ? 1 : -1,
    cursor,
    limit,
    select: LIST_PROJECTION,
    populate: [
      { path: 'customer', select: 'name phone' },
      { path: 'order', select: 'code status' },
      { path: 'messages.staff', select: 'name' }, // "مريم: …" instead of "الفريق: …"
    ],
  });

  res.json(cursorResponse(page.rows.map(toAdminTicketRow), page));
}

export async function ticketsSummary(_req, res) {
  res.json(await countByStatus(SupportTicket, SUPPORT_STATUS_LIST));
}

export async function getTicket(req, res) {
  await sendTicket(res, req.validated.params.id);
}

/** Team reply (text, photos and/or a voice note) → the customer sees it with an unread badge. */
export async function replyToTicket(req, res) {
  const { message, waveform } = req.validated.body;
  assertHasContent(message, req.media);
  const existing = await SupportTicket.findById(req.validated.params.id).select('customer order').lean();
  if (!existing) throw notFound();

  const attachments = await storeAttachments(req.media, { waveform });
  const updated = await SupportTicket.findByIdAndUpdate(
    existing._id,
    {
      $push: { messages: buildMessage({ author: 'staff', staffId: req.admin._id, text: message, attachments }) },
      $set: { status: 'answered', lastMessageAt: new Date() },
      $unset: { waitingSince: 1 },
      $inc: { customerUnread: 1 },
    },
    { runValidators: true },
  );
  if (!updated) {
    await deleteMedia(attachments);
    throw notFound();
  }

  await logActivity(req.admin, ACTIVITY.TICKET_REPLIED, {
    ticket: existing._id,
    customer: existing.customer,
    order: existing.order,
    details: { voice: attachments.some((a) => a.kind === 'audio'), photos: attachments.filter((a) => a.kind === 'image').length },
  });
  await sendTicket(res, existing._id);
}

/** Close (solved) or re-open a conversation. */
export async function updateTicket(req, res) {
  const { status } = req.validated.body;
  // re-opened: waiting for the team from now on (or still since earlier) — closed: nobody waits anymore
  const waiting = status === 'open' ? { $min: { waitingSince: new Date() } } : { $unset: { waitingSince: 1 } };
  const updated = await SupportTicket.findByIdAndUpdate(req.validated.params.id, { $set: { status }, ...waiting });
  if (!updated) throw notFound();

  await logActivity(req.admin, status === 'closed' ? ACTIVITY.TICKET_CLOSED : ACTIVITY.TICKET_REOPENED, {
    ticket: updated._id,
    customer: updated.customer,
    order: updated.order,
  });
  await sendTicket(res, updated._id);
}
