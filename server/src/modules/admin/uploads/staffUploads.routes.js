import { Router } from 'express';
import { PRODUCTS_EDIT_PERMISSIONS, staffUploadSchema } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requireAnyPermission } from '../../../middlewares/auth.js';
import { imageUpload } from '../../../middlewares/upload.js';
import { staffUploadLimiter } from '../../../middlewares/rateLimit.js';
import { idParams } from '../../../core/http.js';
import { logger } from '../../../config/logger.js';
import { discardStaffUpload, storeStaffUpload, sweepExpiredStaffUploads, toStaffUpload } from './staffUploads.service.js';

/**
 * Photos of the products an order is being prepared with — one per request, uploaded as soon as they are picked
 * (a request stays small: the hosting caps bodies at 4.5 MB). Saving the products then names them.
 */
const router = Router();

router.use(requireAnyPermission(...PRODUCTS_EDIT_PERMISSIONS));

router.post(
  '/',
  staffUploadLimiter,
  imageUpload('file', { message: 'الصورة موصلتش — اختارها تاني' }),
  validate({ body: staffUploadSchema }),
  async (req, res) => {
    const upload = await storeStaffUpload({ adminId: req.admin._id, purpose: req.validated.body.purpose, file: req.file });
    res.status(201).json({ upload: toStaffUpload(upload) });

    // now and then, photos nobody saved are deleted (never slows the answer above, never fails it)
    await sweepExpiredStaffUploads().catch((err) => logger.warn({ err }, 'Could not clean up abandoned team photos'));
  },
);

router.delete('/:id', validate({ params: idParams }), async (req, res) => {
  await discardStaffUpload({ adminId: req.admin._id, uploadId: req.validated.params.id });
  res.status(204).end();
});

export default router;
