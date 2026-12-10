import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env.SQL_HOST?.trim();
const sqlDbName = process.env.SQL_DB_NAME?.trim();
const user = process.env.SQL_ADMIN_USER?.trim();
const password = process.env.SQL_ADMIN_PASSWORD;
const port = process.env.SQL_PORT ? Number(process.env.SQL_PORT.trim()) : 5432;
const isCloudHost = Boolean(
  sqlHost &&
    (sqlHost.includes('.supabase.') ||
      sqlHost.includes('.neon.tech') ||
      sqlHost.includes('.render.com'))
);
const useSsl =
  process.env.SQL_SSL === 'true' ||
  (process.env.SQL_SSL !== 'false' && isCloudHost);
const ssl = useSsl ? { rejectUnauthorized: false } : false;

if (!sqlHost) {
  throw new Error('SQL_HOST must be set in environment variables.');
}
if (!sqlDbName) {
  throw new Error('SQL_DB_NAME must be set in environment variables.');
}
if (!user) {
  throw new Error('SQL_ADMIN_USER must be set in environment variables.');
}
if (!password) {
  throw new Error('SQL_ADMIN_PASSWORD must be set in environment variables.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: sqlHost,
    port: Number.isFinite(port) && port > 0 ? port : 5432,
    user,
    password,
    database: sqlDbName,
    ssl,
  },
  verbose: true,
});
