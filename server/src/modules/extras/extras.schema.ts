import { z } from 'zod';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

// ─── Create Extra Payment ───────────────────────────────────
// An extra payment is either for a registered worker (workerId) or for an
// outside / one-off person (personName) — exactly one of the two.
export const createExtraPaymentSchema = z
  .object({
    workerId: z.string().uuid('Invalid worker ID').optional(),
    personName: z.string().trim().min(2, 'Enter the person name').max(255).optional(),
    amount: z.number().positive('Amount must be positive').multipleOf(0.01),
    description: z.string().max(500).optional(),
    paymentDate: z.string().regex(dateRegex, 'Date must be YYYY-MM-DD format'),
  })
  .refine(
    (data) => Boolean(data.workerId) !== Boolean(data.personName),
    {
      message: 'Choose a registered worker or enter an other person name',
      path: ['workerId'],
    }
  );

// ─── Update Extra Payment ───────────────────────────────────
export const updateExtraPaymentSchema = z
  .object({
    workerId: z.string().uuid('Invalid worker ID').optional(),
    personName: z.string().trim().min(2, 'Enter the person name').max(255).optional(),
    amount: z.number().positive('Amount must be positive').multipleOf(0.01).optional(),
    description: z.string().max(500).nullable().optional(),
    paymentDate: z.string().regex(dateRegex, 'Date must be YYYY-MM-DD format').optional(),
  })
  .refine(
    (data) => !(data.workerId && data.personName),
    {
      message: 'Choose either a registered worker or an other person, not both',
      path: ['workerId'],
    }
  );

// ─── Query Extra Payments ───────────────────────────────────
export const extraPaymentQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(1000).default(50),
  date: z.string().regex(dateRegex).optional(),
  startDate: z.string().regex(dateRegex).optional(),
  endDate: z.string().regex(dateRegex).optional(),
  search: z.string().optional(),
  sortBy: z.enum(['payment_date', 'amount', 'created_at']).default('payment_date'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

// ─── Inferred Types ─────────────────────────────────────────
export type CreateExtraPaymentInput = z.infer<typeof createExtraPaymentSchema>;
export type UpdateExtraPaymentInput = z.infer<typeof updateExtraPaymentSchema>;
export type ExtraPaymentQuery = z.infer<typeof extraPaymentQuerySchema>;
