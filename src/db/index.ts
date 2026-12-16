import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

const { Pool } = pg;

let poolInstance: pg.Pool | null = null;
let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function isProductionRuntime(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL === '1' ||
    process.env.VERCEL_ENV === 'production' ||
    process.env.VERCEL_ENV === 'preview'
  );
}

export function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function assertProductionDatabaseConfigured(): void {
  if (isProductionRuntime() && !hasDatabaseUrl()) {
    throw new Error(
      'FATAL: DATABASE_URL is required in production. Ephemeral local JSON storage is disabled.'
    );
  }
}

export function getDb() {
  assertProductionDatabaseConfigured();
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;

  if (!poolInstance) {
    const needsSsl =
      url.includes('sslmode=require') ||
      url.includes('neon.tech') ||
      url.includes('vercel-storage.com') ||
      url.includes('supabase.co') ||
      isProductionRuntime();

    // pg connection-string SSL parameters take precedence over the explicit TLS object.
    // Supply a private provider CA through server config when the system trust store lacks it.
    const target = new URL(url);
    if (needsSsl) {
      for (const key of ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'uselibpqcompat']) {
        target.searchParams.delete(key);
      }
    }
    const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, '\n');
    poolInstance = new Pool({
      connectionString: needsSsl ? target.toString() : url,
      max: 10,
      connectionTimeoutMillis: 8000,
      ssl: needsSsl ? { rejectUnauthorized: true, ...(ca ? { ca } : {}) } : undefined,
    });
    poolInstance.on('error', (error) => {
      console.error('Idle PostgreSQL connection lost', error.message);
    });
  }

  if (!dbInstance) {
    dbInstance = drizzle(poolInstance, { schema });
  }

  return dbInstance;
}
