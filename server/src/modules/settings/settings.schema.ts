import { z } from 'zod';

export const updateFoodAllowanceSchema = z.object({
  foodAllowancePerDay: z.number().min(0, 'Food allowance cannot be negative').max(100000),
});

export type UpdateFoodAllowanceInput = z.infer<typeof updateFoodAllowanceSchema>;
