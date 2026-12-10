import { query, transaction } from '../../config/database';
import { v4 as uuidv4 } from 'uuid';
import {
  CreateWorkerInput,
  UpdateWorkerInput,
  UpdateStatusInput,
  ListWorkersQuery,
} from './workers.schema';

type PartitionType = 'PRODUCTION' | 'LOADING';

interface WorkerRow {
  id: string;
  worker_id: string;
  name: string;
  phone: string | null;
  photo_url: string | null;
  status: string;
  partition_type: PartitionType;
  remarks: string | null;
  created_by_id: string;
  created_at: Date;
  updated_at: Date;
  partition_types_csv?: string | null;
  today_attendance?: string | null;
  balance?: string;
  total_earned?: string;
  production_earned?: string;
  loading_earned?: string;
}

interface CountRow {
  count: string;
}

const PARTITION_ORDER: PartitionType[] = ['PRODUCTION', 'LOADING'];

/**
 * Turn whatever the client sent (`partitionTypes` or the legacy
 * `partitionType`) into a clean, ordered, duplicate-free role list.
 */
function normalizeRoles(input: { partitionTypes?: string[]; partitionType?: string }): PartitionType[] {
  const raw = input.partitionTypes?.length
    ? input.partitionTypes
    : input.partitionType
      ? [input.partitionType]
      : [];

  const selected = new Set(raw);
  return PARTITION_ORDER.filter((role) => selected.has(role));
}

/** Rebuild a role list from the comma-separated aggregate, with a fallback. */
function parseRoles(csv: string | null | undefined, fallback?: string | null): PartitionType[] {
  const parsed = (csv || '')
    .split(',')
    .map((role) => role.trim())
    .filter(Boolean) as PartitionType[];

  if (parsed.length > 0) return PARTITION_ORDER.filter((role) => parsed.includes(role));
  return fallback ? [fallback as PartitionType] : [];
}

async function generateWorkerId(): Promise<string> {
  const result = await query<{ max_num: string | null }>(
    `SELECT MAX(CAST(SUBSTRING(worker_id, 5) AS UNSIGNED)) AS max_num FROM workers`
  );
  const maxNum = result.rows[0]?.max_num ? parseInt(result.rows[0].max_num, 10) : 0;
  const nextNum = maxNum + 1;
  return `WRK-${String(nextNum).padStart(3, '0')}`;
}

export async function createWorker(input: CreateWorkerInput, createdById: string) {
  const roles = normalizeRoles(input);
  if (roles.length === 0) {
    throw Object.assign(new Error('Select at least one role'), { statusCode: 400 });
  }

  const workerId = await generateWorkerId();
  const id = uuidv4();

  await transaction(async (client) => {
    await client.query(
      `INSERT INTO workers (id, worker_id, name, phone, partition_type, remarks, created_by_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, workerId, input.name, input.phone || null, roles[0], input.remarks || null, createdById]
    );

    for (const role of roles) {
      await client.query(
        `INSERT INTO worker_partitions (worker_id, partition_type) VALUES (?, ?)`,
        [id, role]
      );
    }
  });

  return getWorkerById(id);
}

export async function getWorkers(filters: ListWorkersQuery) {
  const { page, limit, search, status, partitionType, sortBy, sortOrder } = filters;
  const offset = (page - 1) * limit;
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (search) {
    conditions.push(`(w.name LIKE ? OR w.worker_id LIKE ? OR w.phone LIKE ?)`);
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  if (status) {
    conditions.push(`w.status = ?`);
    params.push(status);
  }

  // Membership test, so a worker holding both roles matches either filter.
  if (partitionType) {
    conditions.push(
      `EXISTS (SELECT 1 FROM worker_partitions wp_filter
               WHERE wp_filter.worker_id = w.id AND wp_filter.partition_type = ?)`
    );
    params.push(partitionType);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const allowedSortColumns: Record<string, string> = {
    name: 'w.name',
    worker_id: 'w.worker_id',
    created_at: 'w.created_at',
    status: 'w.status',
    partition_type: 'w.partition_type',
  };
  const sortColumn = allowedSortColumns[sortBy] || 'w.created_at';
  const order = sortOrder === 'asc' ? 'ASC' : 'DESC';

  const countResult = await query<CountRow>(
    `SELECT COUNT(*) AS count FROM workers w ${whereClause}`,
    params
  );
  const total = parseInt(countResult.rows[0].count, 10);

  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  const today = d.toISOString().split('T')[0];

  const dataResult = await query<WorkerRow>(
    `SELECT w.*, u.name AS created_by_name, a.status AS today_attendance,
            COALESCE(earned.total, 0) - COALESCE(paid.total, 0) - COALESCE(extra.total, 0) AS balance,
            COALESCE(earned.total, 0) AS total_earned,
            COALESCE(earned.production, 0) AS production_earned,
            COALESCE(earned.loading, 0) AS loading_earned,
            roles.partition_types_csv
     FROM workers w
     LEFT JOIN users u ON w.created_by_id = u.id
     LEFT JOIN attendance a ON w.id = a.worker_id AND a.date = ?
     LEFT JOIN (
       SELECT worker_id,
              SUM(amount) AS total,
              SUM(CASE WHEN partition_type = 'PRODUCTION' THEN amount ELSE 0 END) AS production,
              SUM(CASE WHEN partition_type = 'LOADING' THEN amount ELSE 0 END) AS loading
       FROM work_entries
       GROUP BY worker_id
     ) earned ON earned.worker_id = w.id
     LEFT JOIN (
       SELECT worker_id, SUM(amount) AS total
       FROM payments GROUP BY worker_id
     ) paid ON paid.worker_id = w.id
     LEFT JOIN (
       SELECT worker_id, SUM(amount) AS total
       FROM extra_payments GROUP BY worker_id
     ) extra ON extra.worker_id = w.id
     LEFT JOIN (
       SELECT worker_id,
              GROUP_CONCAT(partition_type ORDER BY FIELD(partition_type, 'PRODUCTION', 'LOADING')) AS partition_types_csv
       FROM worker_partitions
       GROUP BY worker_id
     ) roles ON roles.worker_id = w.id
     ${whereClause}
     ORDER BY ${sortColumn} ${order}
     LIMIT ? OFFSET ?`,
    [today, ...params, limit, offset]
  );

  const workers = dataResult.rows.map((row) => ({
    ...row,
    partition_types: parseRoles(row.partition_types_csv, row.partition_type),
    earnings: {
      production: parseFloat(row.production_earned || '0'),
      loading: parseFloat(row.loading_earned || '0'),
      total: parseFloat(row.total_earned || '0'),
    },
  }));

  return {
    workers,
    total,
    page,
    limit,
  };
}

export async function getWorkerById(id: string) {
  const result = await query<WorkerRow>(
    `SELECT w.*, u.name AS created_by_name,
            (SELECT GROUP_CONCAT(wp.partition_type ORDER BY FIELD(wp.partition_type, 'PRODUCTION', 'LOADING'))
             FROM worker_partitions wp
             WHERE wp.worker_id = w.id) AS partition_types_csv
     FROM workers w
     LEFT JOIN users u ON w.created_by_id = u.id
     WHERE w.id = ?`,
    [id]
  );
  if (result.rows.length === 0) {
    throw Object.assign(new Error('Worker not found'), { statusCode: 404 });
  }

  const row = result.rows[0];
  return {
    ...row,
    partition_types: parseRoles(row.partition_types_csv, row.partition_type),
  };
}

export async function updateWorker(id: string, input: UpdateWorkerInput) {
  const rolesProvided = input.partitionTypes !== undefined || input.partitionType !== undefined;
  const roles = rolesProvided ? normalizeRoles(input) : null;

  if (roles !== null && roles.length === 0) {
    throw Object.assign(new Error('Select at least one role'), { statusCode: 400 });
  }

  const setClauses: string[] = [];
  const params: unknown[] = [];

  if (input.name !== undefined) {
    setClauses.push(`name = ?`);
    params.push(input.name);
  }
  if (input.phone !== undefined) {
    setClauses.push(`phone = ?`);
    params.push(input.phone);
  }
  if (input.photoUrl !== undefined) {
    setClauses.push(`photo_url = ?`);
    params.push(input.photoUrl);
  }
  if (input.remarks !== undefined) {
    setClauses.push(`remarks = ?`);
    params.push(input.remarks);
  }
  if (roles) {
    // Keep the legacy column in sync with the worker's first role.
    setClauses.push(`partition_type = ?`);
    params.push(roles[0]);
  }

  if (setClauses.length === 0) {
    throw Object.assign(new Error('No fields to update'), { statusCode: 400 });
  }

  await transaction(async (client) => {
    await client.query(
      `UPDATE workers SET ${setClauses.join(', ')} WHERE id = ?`,
      [...params, id]
    );

    if (roles) {
      await client.query(`DELETE FROM worker_partitions WHERE worker_id = ?`, [id]);
      for (const role of roles) {
        await client.query(
          `INSERT INTO worker_partitions (worker_id, partition_type) VALUES (?, ?)`,
          [id, role]
        );
      }
    }
  });

  return getWorkerById(id);
}

export async function updateWorkerStatus(id: string, input: UpdateStatusInput) {
  await query(
    `UPDATE workers SET status = ? WHERE id = ?`,
    [input.status, id]
  );
  return getWorkerById(id);
}

export async function deleteWorker(id: string) {
  const workEntries = await query<CountRow>(
    'SELECT COUNT(*) AS count FROM work_entries WHERE worker_id = ?',
    [id]
  );
  if (parseInt(workEntries.rows[0].count, 10) > 0) {
    throw Object.assign(
      new Error('Cannot delete worker with existing work records. Deactivate instead.'),
      { statusCode: 400 }
    );
  }

  const worker = await getWorkerById(id);
  await query('DELETE FROM workers WHERE id = ?', [id]);
  return worker;
}
