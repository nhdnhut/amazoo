import { getDb } from './db';
import { releaseAbandonedOrders } from './server/services/order.service';

/* Every 15 minutes, cancel orders that were never paid within the window and
   put their reserved stock back on sale. */
export function startUpkeep() {
  if (process.env.VITEST) return;
  const sweep = async () => {
    try {
      const r = await releaseAbandonedOrders(await getDb());
      if (r.released) console.log(`[amazoo] released stock from ${r.released} unpaid order(s)`);
    } catch (err) {
      console.error('[amazoo] release sweep failed', err instanceof Error ? err.message : err);
    }
  };
  setTimeout(sweep, 60_000).unref?.();
  setInterval(sweep, 15 * 60_000).unref?.();
}
