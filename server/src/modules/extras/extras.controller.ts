import { Response } from 'express';
import { AuthRequest } from '../../types';
import { sendSuccess, sendError, sendPaginated } from '../../utils/apiResponse';
import * as extrasService from './extras.service';
import { extraPaymentQuerySchema } from './extras.schema';

// ─── POST /api/extras ───────────────────────────────────────
export async function create(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) { sendError(res, 'Not authenticated', 401); return; }
    const entry = await extrasService.createExtraPayment(req.body, req.user.id);
    sendSuccess(res, entry, 'Extra payment recorded', 201);
  } catch (error: unknown) {
    const err = error as Error & { statusCode?: number };
    sendError(res, err.message, err.statusCode || 500);
  }
}

// ─── GET /api/extras ────────────────────────────────────────
export async function getAll(req: AuthRequest, res: Response): Promise<void> {
  try {
    const filters = extraPaymentQuerySchema.parse(req.query);
    const result = await extrasService.getExtraPayments(filters);
    sendPaginated(
      res,
      result.extraPayments,
      result.total,
      result.page,
      result.limit,
      'Extra payments fetched'
    );
  } catch (error: unknown) {
    const err = error as Error & { statusCode?: number };
    sendError(res, err.message, err.statusCode || 500);
  }
}

// ─── GET /api/extras/:id ────────────────────────────────────
export async function getOne(req: AuthRequest, res: Response): Promise<void> {
  try {
    const entry = await extrasService.getExtraPaymentById(req.params.id as string);
    sendSuccess(res, entry, 'Extra payment fetched');
  } catch (error: unknown) {
    const err = error as Error & { statusCode?: number };
    sendError(res, err.message, err.statusCode || 500);
  }
}

// ─── PUT /api/extras/:id ────────────────────────────────────
export async function update(req: AuthRequest, res: Response): Promise<void> {
  try {
    const entry = await extrasService.updateExtraPayment(req.params.id as string, req.body);
    sendSuccess(res, entry, 'Extra payment updated');
  } catch (error: unknown) {
    const err = error as Error & { statusCode?: number };
    sendError(res, err.message, err.statusCode || 500);
  }
}

// ─── DELETE /api/extras/:id ─────────────────────────────────
export async function remove(req: AuthRequest, res: Response): Promise<void> {
  try {
    const entry = await extrasService.deleteExtraPayment(req.params.id as string);
    sendSuccess(res, entry, 'Extra payment deleted');
  } catch (error: unknown) {
    const err = error as Error & { statusCode?: number };
    sendError(res, err.message, err.statusCode || 500);
  }
}
