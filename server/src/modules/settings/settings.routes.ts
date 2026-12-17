import { Router } from 'express';
import * as settingsController from './settings.controller';
import { authenticateToken } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { roleGuard } from '../../middleware/roleGuard';
import { updateFoodAllowanceSchema } from './settings.schema';

const router = Router();

router.use(authenticateToken);

// GET /api/settings/food-allowance — Read daily food allowance (Admin, Manager)
router.get(
  '/food-allowance',
  roleGuard('ADMIN', 'MANAGER'),
  settingsController.getFoodAllowance
);

// PUT /api/settings/food-allowance — Update daily food allowance (Admin only)
router.put(
  '/food-allowance',
  roleGuard('ADMIN'),
  validate(updateFoodAllowanceSchema),
  settingsController.updateFoodAllowance
);

export default router;
