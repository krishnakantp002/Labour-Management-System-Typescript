import { Router } from 'express';
import * as extrasController from './extras.controller';
import { authenticateToken } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { roleGuard } from '../../middleware/roleGuard';
import {
  createExtraPaymentSchema,
  updateExtraPaymentSchema,
} from './extras.schema';

const router = Router();

// All extra payment routes require authentication
router.use(authenticateToken);

// ─── Extra Payment Routes ───────────────────────────────────

// POST /api/extras — Record an extra payment (Admin, Manager)
router.post(
  '/',
  roleGuard('ADMIN', 'MANAGER'),
  validate(createExtraPaymentSchema),
  extrasController.create
);

// GET /api/extras — List extra payments (Admin, Manager)
router.get(
  '/',
  roleGuard('ADMIN', 'MANAGER'),
  extrasController.getAll
);

// GET /api/extras/:id — Single extra payment (Admin, Manager)
router.get(
  '/:id',
  roleGuard('ADMIN', 'MANAGER'),
  extrasController.getOne
);

// PUT /api/extras/:id — Update an extra payment (Admin, Manager)
router.put(
  '/:id',
  roleGuard('ADMIN', 'MANAGER'),
  validate(updateExtraPaymentSchema),
  extrasController.update
);

// DELETE /api/extras/:id — Delete an extra payment (Admin, Manager)
router.delete(
  '/:id',
  roleGuard('ADMIN', 'MANAGER'),
  extrasController.remove
);

export default router;
