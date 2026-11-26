import path from 'node:path';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { loadLocalEnv } from '@/lib/load-env';
import { getDbState } from './index';
import * as schema from './schema';

loadLocalEnv();

export async function runMigrations() {
  const migrationsFolder = path.resolve(process.cwd(), 'drizzle');
  const state = await getDbState();
  if (state.driver === 'pg') {
    await migratePg(state.db as NodePgDatabase<typeof schema>, { migrationsFolder });
  } else {
    await migratePglite(state.db as PgliteDatabase<typeof schema>, { migrationsFolder });
  }
  console.log(`[amazoo] Database migrations applied (${state.driver}).`);
}

if (require.main === module) {
  runMigrations()
    .then(async () => {
      const state = await getDbState();
      if (state.pglite) await state.pglite.close();
      if (state.pool) await state.pool.end();
      process.exit(0);
    })
    .catch((err) => {
      console.error('[amazoo] Migration failed:', err);
      process.exit(1);
    });
}
