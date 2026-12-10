import { v4 as uuidv4 } from 'uuid';
import { query } from '../../config/database';
import {
  CreateExtraPaymentInput,
  UpdateExtraPaymentInput,
  ExtraPaymentQuery,
} from './extras.schema';

interface ExtraPaymentRow {
  id: string;
  worker_id: string | null;
  person_name: string | null;
  amount: string;
  description: string | null;
  payment_date: Date;
  recorded_by_id: string;
  created_at: Date;
}

interface CountRow {
  count: string;
}

async function assertWorkerExists(workerId: string): Promise<void> {
  const worker = await query<{ id: string }>('SELECT id FROM workers WHERE id = ?', [workerId]);
  if (worker.rows.length === 0) {
    throw Object.assign(new Error('Worker not found'), { statusCode: 404 });
  }
}

export async function createExtraPayment(
  input: CreateExtraPaymentInput,
  recordedById: string
) {
  const { workerId, personName, amount, description, paymentDate } = input;

  if (workerId) {
    await assertWorkerExists(workerId);
  }

  const id = uuidv4();
  await query(
    `INSERT INTO extra_payments (id, worker_id, person_name, amount, description, payment_date, recorded_by_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      workerId || null,
      workerId ? null : personName?.trim() || null,
      amount,
      description || null,
      paymentDate,
      recordedById,
    ]
  );

  return getExtraPaymentById(id);
}

export async function getExtraPayments(filters: ExtraPaymentQuery) {
  const { page, limit, date, startDate, endDate, search, sortBy, sortOrder } = filters;
  const offset = (page - 1) * limit;

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (date) {
    conditions.push(`e.payment_date = ?`);
    params.push(date);
  }

  if (startDate) {
    conditions.push(`e.payment_date >= ?`);
    params.push(startDate);
  }

  if (endDate) {
    conditions.push(`e.payment_date <= ?`);
    params.push(endDate);
  }

  if (search) {
    conditions.push(
      `(w.name LIKE ? OR w.worker_id LIKE ? OR e.person_name LIKE ? OR e.description LIKE ?)`
    );
    const term = `%${search}%`;
    params.push(term, term, term, term);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sortColumns: Record<string, string> = {
    payment_date: 'e.payment_date',
    amount: 'e.amount',
    created_at: 'e.created_at',
  };
  const sortCol = sortColumns[sortBy] || 'e.payment_date';
  const order = sortOrder === 'asc' ? 'ASC' : 'DESC';

  const countResult = await query<CountRow>(
    `SELECT COUNT(*) AS count
     FROM extra_payments e
     LEFT JOIN workers w ON e.worker_id = w.id
     ${whereClause}`,
    params
  );
  const total = parseInt(countResult.rows[0].count, 10);

  const dataResult = await query<ExtraPaymentRow>(
    `SELECT e.*,
            w.name AS worker_name, w.worker_id AS worker_code,
            u.name AS recorded_by_name
     FROM extra_payments e
     LEFT JOIN workers w ON e.worker_id = w.id
     LEFT JOIN users u ON e.recorded_by_id = u.id
     ${whereClause}
     ORDER BY ${sortCol} ${order}, e.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    extraPayments: dataResult.rows,
    total,
    page,
    limit,
  };
}

export async function getExtraPaymentById(id: string) {
  const result = await query<ExtraPaymentRow>(
    `SELECT e.*,
            w.name AS worker_name, w.worker_id AS worker_code,
            u.name AS recorded_by_name
     FROM extra_payments e
     LEFT JOIN workers w ON e.worker_id = w.id
     LEFT JOIN users u ON e.recorded_by_id = u.id
     WHERE e.id = ?`,
    [id]
  );

  if (result.rows.length === 0) {
    throw Object.assign(new Error('Extra payment not found'), { statusCode: 404 });
  }

  return result.rows[0];
}

export async function updateExtraPayment(id: string, input: UpdateExtraPaymentInput) {
  const existing = await getExtraPaymentById(id);
  const setClauses: string[] = [];
  const params: unknown[] = [];

  if (input.workerId !== undefined) {
    await assertWorkerExists(input.workerId);
    setClauses.push(`worker_id = ?`, `person_name = NULL`);
    params.push(input.workerId);
  }

  if (input.personName !== undefined) {
    if (existing.worker_id) {
      // switching from a registered worker to an outside person
      setClauses.push(`worker_id = NULL`);
    }
    setClauses.push(`person_name = ?`);
    params.push(input.personName.trim());
  }

  if (input.amount !== undefined) {
    setClauses.push(`amount = ?`);
    params.push(input.amount);
  }

  if (input.description !== undefined) {
    setClauses.push(`description = ?`);
    params.push(input.description);
  }

  if (input.paymentDate !== undefined) {
    setClauses.push(`payment_date = ?`);
    params.push(input.paymentDate);
  }

  if (setClauses.length === 0) {
    throw Object.assign(new Error('No fields to update'), { statusCode: 400 });
  }

  await query(
    `UPDATE extra_payments SET ${setClauses.join(', ')} WHERE id = ?`,
    [...params, id]
  );

  return getExtraPaymentById(id);
}

export async function deleteExtraPayment(id: string) {
  const result = await query<ExtraPaymentRow>(
    'SELECT * FROM extra_payments WHERE id = ?',
    [id]
  );
  if (result.rows.length === 0) {
    throw Object.assign(new Error('Extra payment not found'), { statusCode: 404 });
  }

  await query('DELETE FROM extra_payments WHERE id = ?', [id]);
  return result.rows[0];
}
