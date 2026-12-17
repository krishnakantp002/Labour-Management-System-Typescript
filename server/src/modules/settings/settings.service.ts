import { query } from '../../config/database';

const FOOD_ALLOWANCE_KEY = 'food_allowance_per_day';

export async function getFoodAllowancePerDay(): Promise<number> {
  const result = await query<{ setting_value: string }>(
    'SELECT setting_value FROM app_settings WHERE setting_key = ?',
    [FOOD_ALLOWANCE_KEY]
  );

  if (result.rows.length === 0) return 0;
  const value = parseFloat(result.rows[0].setting_value);
  return Number.isFinite(value) ? value : 0;
}

export async function getSettings() {
  return {
    foodAllowancePerDay: await getFoodAllowancePerDay(),
  };
}

export async function updateFoodAllowancePerDay(value: number) {
  await query(
    `INSERT INTO app_settings (setting_key, setting_value)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [FOOD_ALLOWANCE_KEY, value.toFixed(2)]
  );

  return { foodAllowancePerDay: value };
}
