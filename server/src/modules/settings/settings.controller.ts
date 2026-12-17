import { Response } from 'express';
import { AuthRequest } from '../../types';
import { sendSuccess, sendError } from '../../utils/apiResponse';
import * as settingsService from './settings.service';

// ─── GET /api/settings/food-allowance ────────────────────
export async function getFoodAllowance(_req: AuthRequest, res: Response): Promise<void> {
  try {
    const settings = await settingsService.getSettings();
    sendSuccess(res, settings, 'Settings fetched');
  } catch (error: unknown) {
    const err = error as Error & { statusCode?: number };
    sendError(res, err.message, err.statusCode || 500);
  }
}

// ─── PUT /api/settings/food-allowance ────────────────────
export async function updateFoodAllowance(req: AuthRequest, res: Response): Promise<void> {
  try {
    const settings = await settingsService.updateFoodAllowancePerDay(
      req.body.foodAllowancePerDay
    );
    sendSuccess(res, settings, 'Food allowance updated');
  } catch (error: unknown) {
    const err = error as Error & { statusCode?: number };
    sendError(res, err.message, err.statusCode || 500);
  }
}
