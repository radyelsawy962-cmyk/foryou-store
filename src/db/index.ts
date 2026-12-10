import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const host = process.env.SQL_HOST?.trim();
    const user = process.env.SQL_USER?.trim();
    const password = process.env.SQL_PASSWORD;
    const database = process.env.SQL_DB_NAME?.trim();
    const port = process.env.SQL_PORT ? Number(process.env.SQL_PORT.trim()) : 5432;
    const isCloudHost = Boolean(
      host &&
        (host.includes('.supabase.') ||
          host.includes('.neon.tech') ||
          host.includes('.render.com'))
    );
    const useSsl =
      process.env.SQL_SSL === 'true' ||
      (process.env.SQL_SSL !== 'false' && isCloudHost);

    global._postgresPool = new Pool({
      host,
      port: Number.isFinite(port) && port > 0 ? port : 5432,
      user,
      password,
      database,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 10,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    });

    global._postgresPool.on('error', (err: Error & { code?: string }) => {
      const msg = err?.message || '';
      const isExpectedIdleDrop =
        msg.includes('Connection terminated unexpectedly') ||
        msg.includes('Connection terminated') ||
        err?.code === 'ECONNRESET' ||
        err?.code === 'EPIPE' ||
        err?.code === '57P01';
      if (isExpectedIdleDrop) {
        console.warn('SQL pool recycled an idle client after server disconnect.');
        return;
      }
      console.error('SQL pool error:', msg || 'unknown');
    });
  }
  return global._postgresPool;
};

export const pool = createPool();

export const db = drizzle(pool, { schema });
