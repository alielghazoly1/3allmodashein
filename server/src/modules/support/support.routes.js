import { Router } from 'express';
import { createTicketSchema, ticketReplySchema } from '@3allmoda/shared';
import { validate } from '../../middlewares/validate.js';
import { requireCustomer } from '../../middlewares/auth.js';
import { supportLimiter } from '../../middlewares/rateLimit.js';
import { supportMediaUpload } from '../../middlewares/upload.js';
import { idParams } from '../../core/http.js';
import * as support from './support.controller.js';

const router = Router();

router.use(requireCustomer);

router.get('/tickets', support.listMyTickets);
router.get('/unread', support.unreadCount);
// text (JSON) or text + photos + voice note (multipart)
router.post('/tickets', supportLimiter, supportMediaUpload(), validate({ body: createTicketSchema }), support.createTicket);
router.get('/tickets/:id', validate({ params: idParams }), support.getMyTicket);
router.post(
  '/tickets/:id/messages',
  validate({ params: idParams }),
  supportLimiter,
  supportMediaUpload(),
  validate({ body: ticketReplySchema }),
  support.replyToMyTicket,
);

export default router;
