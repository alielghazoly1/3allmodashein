import { Router } from 'express';
import { PERMISSIONS as P, ticketReplySchema, updateTicketSchema } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import { supportMediaUpload } from '../../../middlewares/upload.js';
import { idParams } from '../../../core/http.js';
import * as support from './adminSupport.controller.js';

const router = Router();

router.use(requirePermission(P.SUPPORT_MANAGE));

router.get('/', validate({ query: support.ticketsQuery }), support.listTickets);
router.get('/summary', support.ticketsSummary);
router.get('/:id', validate({ params: idParams }), support.getTicket);
router.post('/:id/messages', validate({ params: idParams }), supportMediaUpload(), validate({ body: ticketReplySchema }), support.replyToTicket);
router.patch('/:id', validate({ params: idParams, body: updateTicketSchema }), support.updateTicket);

export default router;
