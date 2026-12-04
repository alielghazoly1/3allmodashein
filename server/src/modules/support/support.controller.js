import mongoose from 'mongoose';
import { SUPPORT_LIMITS } from '@3allmoda/shared';
import { SupportTicket } from '../../models/SupportTicket.js';
import { Order } from '../../models/Order.js';
import { ApiError } from '../../core/ApiError.js';
import { deleteMedia } from '../../services/storage.js';
import { getSettings } from '../../services/settings.js';
import { toCustomerTicket, toCustomerTicketRow } from '../../serializers/support.serializer.js';
import { TICKET_POPULATE, assertHasContent, buildMessage, createTicket as createTicketRecord, storeAttachments } from './support.service.js';

const notFound = () => ApiError.notFound('المحادثة دي مش موجودة');

/** Lists only need the last few messages (to show a preview of the last human message). */
export const LIST_PROJECTION = {
  code: 1,
  topic: 1,
  status: 1,
  customer: 1,
  order: 1,
  lastMessageAt: 1,
  waitingSince: 1,
  customerUnread: 1,
  createdAt: 1,
  messages: { $slice: -3 },
};

export async function listMyTickets(req, res) {
  const tickets = await SupportTicket.find({ customer: req.customer._id })
    .sort({ lastMessageAt: -1 })
    .limit(100)
    .select(LIST_PROJECTION)
    .populate('order', 'code status')
    .lean();
  res.json({ items: tickets.map(toCustomerTicketRow) });
}

/** Number of team replies the customer hasn't read yet (navigation badge). */
export async function unreadCount(req, res) {
  const [row] = await SupportTicket.aggregate([
    { $match: { customer: new mongoose.Types.ObjectId(String(req.customer._id)), customerUnread: { $gt: 0 } } },
    { $group: { _id: null, total: { $sum: '$customerUnread' } } },
  ]);
  res.json({ unread: row?.total ?? 0 });
}

export async function createTicket(req, res) {
  const { topic, orderId, message, waveform } = req.validated.body;
  assertHasContent(message, req.media);

  if (orderId && !(await Order.exists({ _id: orderId, customer: req.customer._id }))) {
    throw ApiError.notFound('الطلب ده مش موجود في حسابك');
  }
  const open = await SupportTicket.countDocuments({ customer: req.customer._id, status: { $ne: 'closed' } });
  if (open >= SUPPORT_LIMITS.maxOpenTicketsPerCustomer) {
    throw ApiError.tooMany('عندك محادثات كتير مفتوحة — كمّل في واحدة منهم وهنرد عليك في أقرب وقت', 'TOO_MANY_TICKETS');
  }

  const attachments = await storeAttachments(req.media, { waveform });
  try {
    const settings = await getSettings();
    const ticket = await createTicketRecord({
      customerId: req.customer._id,
      topic,
      orderId,
      firstMessage: buildMessage({ author: 'customer', text: message, attachments }),
      autoReply: settings.autoReplyEnabled ? settings.autoReplyMessage : null,
    });
    const full = await SupportTicket.findById(ticket._id).populate(TICKET_POPULATE).lean();
    res.status(201).json({ ticket: toCustomerTicket(full) });
  } catch (err) {
    await deleteMedia(attachments);
    throw err;
  }
}

export async function getMyTicket(req, res) {
  const ticket = await SupportTicket.findOneAndUpdate(
    { _id: req.validated.params.id, customer: req.customer._id },
    { $set: { customerUnread: 0 } }, // opening the conversation marks the replies as read
    { returnDocument: 'after' },
  )
    .populate(TICKET_POPULATE)
    .lean();
  if (!ticket) throw notFound();
  res.json({ ticket: toCustomerTicket(ticket) });
}

/** A customer message re-opens the conversation for the team. */
export async function replyToMyTicket(req, res) {
  const { message, waveform } = req.validated.body;
  assertHasContent(message, req.media);
  if (!(await SupportTicket.exists({ _id: req.validated.params.id, customer: req.customer._id }))) throw notFound();

  const attachments = await storeAttachments(req.media, { waveform });
  const sent = buildMessage({ author: 'customer', text: message, attachments });
  const ticket = await SupportTicket.findOneAndUpdate(
    { _id: req.validated.params.id, customer: req.customer._id },
    {
      $push: { messages: sent },
      $set: { status: 'open', lastMessageAt: sent.at, customerUnread: 0 },
      $min: { waitingSince: sent.at }, // already waiting → keeps the first unanswered message's time
    },
    { returnDocument: 'after', runValidators: true },
  )
    .populate(TICKET_POPULATE)
    .lean();

  if (!ticket) {
    await deleteMedia(attachments);
    throw notFound();
  }
  res.json({ ticket: toCustomerTicket(ticket) });
}
