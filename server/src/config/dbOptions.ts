import fs from 'fs';
import type { ConnectionOptions, PoolOptions } from 'mysql2/promise';

/**
 * Builds mysql2 connection options from DATABASE_URL and optional SSL/CA env vars.
 * Enables TLS automatically for remote hosts (such as TiDB Cloud) unless DB_SSL=false.
 */
export function buildMysqlConnectionOptions(databaseUrl: string): ConnectionOptions {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set');
  }

  const parsed = new URL(databaseUrl);
  const host = parsed.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  const sslMode = (process.env.DB_SSL || '').toLowerCase();
  const sslParam = (parsed.searchParams.get('ssl') || parsed.searchParams.get('ssl-mode') || '').toLowerCase();

  const useSsl =
    sslMode === 'true' ||
    sslMode === '1' ||
    sslParam === 'required' ||
    sslParam === 'verify_identity' ||
    (sslMode !== 'false' && !isLocal);

  const database = parsed.pathname
    ? decodeURIComponent(parsed.pathname.replace(/^\//, ''))
    : undefined;

  const options: ConnectionOptions = {
    host,
    port: parsed.port ? parseInt(parsed.port, 10) : 3306,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    ...(database ? { database } : {}),
  };

  if (useSsl) {
    const caPath = process.env.DB_CA_PATH;
    options.ssl =
      caPath && fs.existsSync(caPath)
        ? { minVersion: 'TLSv1.2', ca: fs.readFileSync(caPath, 'utf-8'), rejectUnauthorized: true }
        : { minVersion: 'TLSv1.2', rejectUnauthorized: true };
  }

  return options;
}

/**
 * Builds mysql2 pool options with a serverless-friendly default connection limit.
 */
export function buildMysqlPoolOptions(databaseUrl: string): PoolOptions {
  const connectionLimit = parseInt(process.env.DB_CONNECTION_LIMIT || '5', 10);
  return {
    ...buildMysqlConnectionOptions(databaseUrl),
    waitForConnections: true,
    connectionLimit: Number.isFinite(connectionLimit) && connectionLimit > 0 ? connectionLimit : 5,
    queueLimit: 0,
  };
}
