import { Router } from 'express';
import { PERMISSIONS as P, updateCustomerSchema } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import { cursorQuery, idParams } from '../../../core/http.js';
import * as customers from './customers.controller.js';

const router = Router();

router.use(requirePermission(P.CUSTOMERS_READ));

router.get('/', validate({ query: customers.customersQuery }), customers.listCustomers);
router.get('/summary', customers.customersSummary); // online now + customers per source
router.get('/:id', validate({ params: idParams }), customers.getCustomer);
router.get('/:id/presence', validate({ params: idParams }), customers.customerPresence);
router.get('/:id/insights', validate({ params: idParams }), customers.customerInsights);
router.get('/:id/visits', validate({ params: idParams, query: cursorQuery }), customers.customerVisits);
router.patch(
  '/:id',
  requirePermission(P.CUSTOMERS_MANAGE),
  validate({ params: idParams, body: updateCustomerSchema }),
  customers.updateCustomer,
);
router.post(
  '/:id/reset-password',
  requirePermission(P.CUSTOMERS_MANAGE),
  validate({ params: idParams }),
  customers.resetCustomerPassword,
);

export default router;
