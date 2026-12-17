import { v4 as uuidv4 } from 'uuid';
import { query, transaction } from '../../config/database';
import {
  CreateWorkEntryInput,
  BulkWorkEntryInput,
  WorkEntryQuery,
} from './work.schema';

interface WorkEntryRow {
  id: string;
  worker_id: string;
  product_id: string;
  partition_type: 'PRODUCTION' | 'LOADING';
  quantity_tons: string;
  rate_used: string;
  amount: string;
  work_date: Date;
  recorded_by_id: string;
  created_at: Date;
}

interface RateRow {
  rate_per_ton: string;
}

interface CountRow {
  count: string;
}

interface DailySummaryRow {
  total_entries: string;
  total_tons: string;
  total_amount: string;
  unique_workers: string;
}

async function getCurrentRate(productId: string): Promise<number> {
  const result = await query<RateRow>(
    `SELECT rate_per_ton FROM rates
     WHERE product_id = ?
     ORDER BY effective_from DESC
     LIMIT 1`,
    [productId]
  );

  if (result.rows.length === 0) {
    throw Object.assign(
      new Error('No rate set for this product. Set a rate first.'),
      { statusCode: 400 }
    );
  }

  return parseFloat(result.rows[0].rate_per_ton);
}

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Role used when the client doesn't send one: the worker's default
 * (first) role from the workers table.
 */
async function getWorkerDefaultPartition(workerId: string): Promise<'PRODUCTION' | 'LOADING'> {
  const result = await query<{ partition_type: 'PRODUCTION' | 'LOADING' }>(
    'SELECT partition_type FROM workers WHERE id = ?',
    [workerId]
  );

  if (result.rows.length === 0) {
    throw Object.assign(new Error('Worker not found'), { statusCode: 404 });
  }

  return result.rows[0].partition_type;
}

/**
 * Splits a total quantity into `count` equal parts (2 decimal places) whose
 * sum is exactly the original total. Leftover hundredths go to the first
 * workers, e.g. 10.00 tons among 3 → [3.34, 3.33, 3.33].
 */
function splitEqually(total: number, count: number): number[] {
  const totalHundredths = Math.round(total * 100);
  const base = Math.floor(totalHundredths / count);
  const remainder = totalHundredths - base * count;

  return Array.from({ length: count }, (_, i) =>
    (base + (i < remainder ? 1 : 0)) / 100
  );
}

export async function createWorkEntry(input: CreateWorkEntryInput, recordedById: string) {
  const { productId, quantityTons, workDate } = input;

  const workerIds = [
    ...new Set(
      input.workerIds && input.workerIds.length > 0
        ? input.workerIds
        : input.workerId
          ? [input.workerId]
          : []
    ),
  ];

  if (workerIds.length === 0) {
    throw Object.assign(new Error('Select at least one worker'), { statusCode: 400 });
  }

  const partitionType = input.partitionType ?? (await getWorkerDefaultPartition(workerIds[0]));
  const rateUsed = await getCurrentRate(productId);
  const totalAmount = round2(quantityTons * rateUsed);

  // ─── Single worker: keep the original behaviour ───────────
  if (workerIds.length === 1) {
    const id = uuidv4();

    await query(
      `INSERT INTO work_entries (id, worker_id, product_id, partition_type, quantity_tons, rate_used, amount, work_date, recorded_by_id) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, workerIds[0], productId, partitionType, quantityTons, rateUsed, totalAmount, workDate, recordedById]
    );

    const result = await query<WorkEntryRow>('SELECT * FROM work_entries WHERE id = ?', [id]);
    return result.rows[0];
  }

  // ─── Multiple workers: divide the quantity (and amount) equally ───
  const quantities = splitEqually(quantityTons, workerIds.length);

  if (quantities[quantities.length - 1] <= 0) {
    throw Object.assign(
      new Error(
        `Total quantity is too small to split among ${workerIds.length} workers. Minimum is ${(
          workerIds.length / 100
        ).toFixed(2)} tons.`
      ),
      { statusCode: 400 }
    );
  }

  const amounts = quantities.map((qty) => round2(qty * rateUsed));
  const amountsSum = round2(amounts.reduce((sum, a) => sum + a, 0));
  // Absorb any rounding difference in the first share so the total stays exact.
  amounts[0] = round2(amounts[0] + round2(totalAmount - amountsSum));

  const results = await transaction(async (client: any) => {
    const created = [];

    for (let i = 0; i < workerIds.length; i++) {
      const id = uuidv4();

      await client.query(
        `INSERT INTO work_entries (id, worker_id, product_id, partition_type, quantity_tons, rate_used, amount, work_date, recorded_by_id) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, workerIds[i], productId, partitionType, quantities[i], rateUsed, amounts[i], workDate, recordedById]
      );

      const [rows] = await client.query('SELECT * FROM work_entries WHERE id = ?', [id]);
      created.push(rows[0]);
    }

    return created;
  });

  return {
    workerCount: results.length,
    totalQuantityTons: quantityTons,
    totalAmount: totalAmount.toFixed(2),
    rateUsed,
    entries: results,
  };
}

export async function bulkCreateWorkEntries(input: BulkWorkEntryInput, recordedById: string) {
  const { workDate, entries } = input;

  const uniqueProductIds = [...new Set(entries.map((e) => e.productId))];
  const rateMap = new Map<string, number>();

  for (const productId of uniqueProductIds) {
    rateMap.set(productId, await getCurrentRate(productId));
  }

  // Resolve each worker's default role once, before opening the transaction.
  const defaultPartitions = new Map<string, 'PRODUCTION' | 'LOADING'>();
  for (const entry of entries) {
    if (!entry.partitionType && !defaultPartitions.has(entry.workerId)) {
      defaultPartitions.set(entry.workerId, await getWorkerDefaultPartition(entry.workerId));
    }
  }

  const results = await transaction(async (client: any) => {
    const created = [];

    for (const entry of entries) {
      const rateUsed = rateMap.get(entry.productId)!;
      const partitionType = entry.partitionType ?? defaultPartitions.get(entry.workerId)!;
      const amount = parseFloat((entry.quantityTons * rateUsed).toFixed(2));
      const id = uuidv4();

      await client.query(
        `INSERT INTO work_entries (id, worker_id, product_id, partition_type, quantity_tons, rate_used, amount, work_date, recorded_by_id) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, entry.workerId, entry.productId, partitionType, entry.quantityTons, rateUsed, amount, workDate, recordedById]
      );
      
      const [rows] = await client.query('SELECT * FROM work_entries WHERE id = ?', [id]);
      created.push(rows[0]);
    }

    return created;
  });

  const totalAmount = results.reduce(
    (sum, r) => sum + parseFloat(r.amount),
    0
  );

  return {
    workDate,
    totalEntries: results.length,
    totalAmount: totalAmount.toFixed(2),
    entries: results,
  };
}

export async function getWorkEntries(filters: WorkEntryQuery) {
  const { page, limit, workerId, productId, date, startDate, endDate, sortBy, sortOrder } = filters;
  const offset = (page - 1) * limit;

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (workerId) {
    conditions.push(`we.worker_id = ?`);
    params.push(workerId);
  }

  if (productId) {
    conditions.push(`we.product_id = ?`);
    params.push(productId);
  }

  if (date) {
    conditions.push(`we.work_date = ?`);
    params.push(date);
  }

  if (startDate) {
    conditions.push(`we.work_date >= ?`);
    params.push(startDate);
  }

  if (endDate) {
    conditions.push(`we.work_date <= ?`);
    params.push(endDate);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sortColumns: Record<string, string> = {
    work_date: 'we.work_date',
    amount: 'we.amount',
    quantity_tons: 'we.quantity_tons',
    created_at: 'we.created_at',
  };
  const sortCol = sortColumns[sortBy] || 'we.work_date';
  const order = sortOrder === 'asc' ? 'ASC' : 'DESC';

  const countResult = await query<CountRow>(
    `SELECT COUNT(*) AS count FROM work_entries we ${whereClause}`,
    params
  );
  const total = parseInt(countResult.rows[0].count, 10);

  const dataResult = await query<WorkEntryRow>(
    `SELECT we.*,
            w.name AS worker_name, w.worker_id AS worker_code, w.worker_id AS worker_human_id,
            p.name AS product_name,
            we.rate_used AS rate_applied,
            we.amount AS total_amount,
            u.name AS recorded_by_name
     FROM work_entries we
     JOIN workers w ON we.worker_id = w.id
     JOIN products p ON we.product_id = p.id
     LEFT JOIN users u ON we.recorded_by_id = u.id
     ${whereClause}
     ORDER BY ${sortCol} ${order}, w.name ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    workEntries: dataResult.rows,
    total,
    page,
    limit,
  };
}

export async function getWorkEntryById(id: string) {
  const result = await query<WorkEntryRow>(
    `SELECT we.*,
            w.name AS worker_name, w.worker_id AS worker_code, w.worker_id AS worker_human_id,
            p.name AS product_name,
            we.rate_used AS rate_applied,
            we.amount AS total_amount,
            u.name AS recorded_by_name
     FROM work_entries we
     JOIN workers w ON we.worker_id = w.id
     JOIN products p ON we.product_id = p.id
     LEFT JOIN users u ON we.recorded_by_id = u.id
     WHERE we.id = ?`,
    [id]
  );

  if (result.rows.length === 0) {
    throw Object.assign(new Error('Work entry not found'), { statusCode: 404 });
  }

  return result.rows[0];
}

export async function getDailySummary(date?: string) {
  const targetDate = date || new Date().toISOString().split('T')[0];

  const summary = await query<DailySummaryRow>(
    `SELECT
       COUNT(*) AS total_entries,
       COALESCE(SUM(quantity_tons), 0) AS total_tons,
       COALESCE(SUM(amount), 0) AS total_amount,
       COUNT(DISTINCT worker_id) AS unique_workers
     FROM work_entries
     WHERE work_date = ?`,
    [targetDate]
  );

  const breakdown = await query<WorkEntryRow>(
    `SELECT w.name AS worker_name, w.worker_id AS worker_code, w.worker_id AS worker_human_id,
            p.name AS product_name, we.partition_type,
            we.quantity_tons, we.rate_used AS rate_applied, we.amount AS total_amount
     FROM work_entries we
     JOIN workers w ON we.worker_id = w.id
     JOIN products p ON we.product_id = p.id
     WHERE we.work_date = ?
     ORDER BY w.name ASC`,
    [targetDate]
  );

  const s = summary.rows[0];
  return {
    date: targetDate,
    totalEntries: parseInt(s.total_entries, 10),
    totalTons: parseFloat(s.total_tons),
    totalAmount: parseFloat(s.total_amount),
    uniqueWorkers: parseInt(s.unique_workers, 10),
    entries: breakdown.rows,
  };
}

export async function getWorkerEarnings(workerId: string, startDate?: string, endDate?: string) {
  const conditions: string[] = ['we.worker_id = ?'];
  const params: unknown[] = [workerId];

  if (startDate) {
    conditions.push(`we.work_date >= ?`);
    params.push(startDate);
  }

  if (endDate) {
    conditions.push(`we.work_date <= ?`);
    params.push(endDate);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const summaryResult = await query<DailySummaryRow>(
    `SELECT
       COUNT(*) AS total_entries,
       COALESCE(SUM(quantity_tons), 0) AS total_tons,
       COALESCE(SUM(amount), 0) AS total_amount,
       COUNT(DISTINCT work_date) AS unique_workers
     FROM work_entries we
     ${whereClause}`,
    params
  );

  const entries = await query<WorkEntryRow>(
    `SELECT we.*, p.name AS product_name,
            we.rate_used AS rate_applied,
            we.amount AS total_amount
     FROM work_entries we
     JOIN products p ON we.product_id = p.id
     ${whereClause}
     ORDER BY we.work_date DESC`,
    params
  );

  // Earnings split by the role the work was performed under.
  const partitionResult = await query<{
    partition_type: 'PRODUCTION' | 'LOADING';
    total_amount: string;
    total_tons: string;
    total_entries: string;
  }>(
    `SELECT we.partition_type,
            COALESCE(SUM(we.amount), 0) AS total_amount,
            COALESCE(SUM(we.quantity_tons), 0) AS total_tons,
            COUNT(*) AS total_entries
     FROM work_entries we
     ${whereClause}
     GROUP BY we.partition_type`,
    params
  );

  const emptyShare = () => ({ earnings: 0, tons: 0, entries: 0 });
  const byPartition = {
    PRODUCTION: emptyShare(),
    LOADING: emptyShare(),
  };

  for (const row of partitionResult.rows) {
    if (row.partition_type !== 'PRODUCTION' && row.partition_type !== 'LOADING') continue;
    byPartition[row.partition_type] = {
      earnings: parseFloat(row.total_amount),
      tons: parseFloat(row.total_tons),
      entries: parseInt(row.total_entries, 10),
    };
  }

  const s = summaryResult.rows[0];

  // Food allowance deducted for present attendance days in the same range.
  const foodConditions: string[] = ['a.worker_id = ?'];
  const foodParams: unknown[] = [workerId];
  if (startDate) {
    foodConditions.push(`a.date >= ?`);
    foodParams.push(startDate);
  }
  if (endDate) {
    foodConditions.push(`a.date <= ?`);
    foodParams.push(endDate);
  }
  const foodResult = await query<{ total: string }>(
    `SELECT COALESCE(SUM(a.food_allowance), 0) AS total
     FROM attendance a
     WHERE ${foodConditions.join(' AND ')}`,
    foodParams
  );

  const totalEarnings = parseFloat(s.total_amount);
  const totalFoodAllowance = parseFloat(foodResult.rows[0]?.total || '0');

  return {
    workerId,
    totalEntries: parseInt(s.total_entries, 10),
    totalTons: parseFloat(s.total_tons),
    totalEarnings,
    totalFoodAllowance,
    netEarnings: parseFloat((totalEarnings - totalFoodAllowance).toFixed(2)),
    workingDays: parseInt(s.unique_workers, 10),
    byPartition,
    entries: entries.rows,
  };
}

export async function deleteWorkEntry(id: string) {
  const result = await query<WorkEntryRow>('SELECT * FROM work_entries WHERE id = ?', [id]);
  if (result.rows.length === 0) {
    throw Object.assign(new Error('Work entry not found'), { statusCode: 404 });
  }

  await query('DELETE FROM work_entries WHERE id = ?', [id]);
  return result.rows[0];
}
