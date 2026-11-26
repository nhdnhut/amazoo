import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { Pool } from 'pg';
import * as schema from './schema';
import { getDatabaseUrl } from '@/lib/env';

export type AmazooDb =
  | PgliteDatabase<typeof schema>
  | NodePgDatabase<typeof schema>;

type DbState = {
  db: AmazooDb;
  driver: 'pglite' | 'pg';
  pglite?: PGlite;
  pool?: Pool;
};

declare global {
  // eslint-disable-next-line no-var
  var __amazooDbPromise: Promise<DbState> | undefined;
}

async function createDbState(): Promise<DbState> {
  const url = getDatabaseUrl();
  if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
    const pool = new Pool({ connectionString: url, max: 15 });
    const db = drizzlePg(pool, { schema });
    return { db, driver: 'pg', pool };
  }

  const rawPath = url.startsWith('pglite://') ? url.slice('pglite://'.length) : './.data/postgres';
  const resolvedPath = path.isAbsolute(rawPath) ? rawPath : path.resolve(process.cwd(), rawPath);
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  const client = new PGlite(resolvedPath);
  await client.waitReady;
  const db = drizzlePglite(client, { schema });
  return { db, driver: 'pglite', pglite: client };
}

export async function getDbState(): Promise<DbState> {
  if (!globalThis.__amazooDbPromise) {
    globalThis.__amazooDbPromise = createDbState();
  }
  return globalThis.__amazooDbPromise;
}

export async function getDb(): Promise<AmazooDb> {
  const state = await getDbState();
  return state.db;
}

/**
 * Creates a fresh in-memory PGlite database and runs SQL migrations for isolated Vitest integration tests.
 */
export async function createIsolatedTestDb(): Promise<{
  db: PgliteDatabase<typeof schema>;
  client: PGlite;
  close: () => Promise<void>;
}> {
  const client = new PGlite('memory://');
  await client.waitReady;
  const db = drizzlePglite(client, { schema });
  const migrationsFolder = path.resolve(process.cwd(), 'drizzle');
  await migratePglite(db, { migrationsFolder });
  return {
    db,
    client,
    close: async () => {
      await client.close();
    },
  };
}
