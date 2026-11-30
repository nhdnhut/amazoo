import { and, eq, like, notInArray } from 'drizzle-orm';
import { loadLocalEnv } from '@/lib/load-env';
import { hashPassword, verifyPassword } from '@/lib/security/password';
import { getDbState } from './index';
import { roles, sessions, userRoles, users } from './schema';

/* Judge account for a competition jury, from the environment only:
     AMAZOO_JUDGE_USER, AMAZOO_JUDGE_PASSWORD → a SUPER_ADMIN, and
     AMAZOO_JUDGE_SHOPPER_USER → a customer (same password); both sign in
   with the user name (stored as <name>@judges.local, a reserved address).
   Runs at container start; without the variables any judge account is
   suspended and signed out. */

loadLocalEnv();
export const JUDGE_DOMAIN = 'judges.local';

export async function ensureJudge() {
  const state = await getDbState();
  const db = state.db;
  const password = process.env.AMAZOO_JUDGE_PASSWORD ?? '';
  const specs = [
    { user: process.env.AMAZOO_JUDGE_USER, role: 'SUPER_ADMIN', name: 'Giám khảo · Amazoo' },
    // A shopper account: buy, pay with Stripe test cards, link NoosID.
    { user: process.env.AMAZOO_JUDGE_SHOPPER_USER, role: 'CUSTOMER', name: 'Giám khảo · Người mua' },
  ];
  const wanted: string[] = [];
  for (const spec of specs) {
    const user = (spec.user ?? '').trim().toLowerCase();
    if (!user || !password || !/^[a-z0-9._-]{3,60}$/.test(user)) continue;
    const email = `${user}@${JUDGE_DOMAIN}`;
    wanted.push(email);
    let [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!u) {
      [u] = await db
        .insert(users)
        .values({ email, name: spec.name, phone: spec.role === 'CUSTOMER' ? '+84 900 000 777' : null, passwordHash: await hashPassword(password), status: 'ACTIVE', emailVerifiedAt: new Date(), preferences: { deliveryLocation: 'Ho Chi Minh City, District 1', currency: 'USD' } })
        .returning();
    } else if (u.status !== 'ACTIVE' || !(await verifyPassword(password, u.passwordHash))) {
      await db.update(users).set({ passwordHash: await hashPassword(password), status: 'ACTIVE' }).where(eq(users.id, u.id));
    }
    const [role] = await db.select().from(roles).where(eq(roles.code, spec.role)).limit(1);
    if (role) await db.insert(userRoles).values({ userId: u.id, roleId: role.id }).onConflictDoNothing();
  }
  const stale = await db
    .update(users)
    .set({ status: 'SUSPENDED' })
    .where(and(like(users.email, `%@${JUDGE_DOMAIN}`), wanted.length ? notInArray(users.email, wanted) : undefined))
    .returning();
  for (const s of stale) await db.delete(sessions).where(eq(sessions.userId, s.id));
  console.log(`[amazoo] judge accounts ready: ${wanted.length}`);

  // Sample accounts whose README passwords are public: suspended on a public
  // deployment unless still using their default password is explicitly allowed.
  if (process.env.AMAZOO_PUBLIC_SAMPLE_ACCOUNTS !== 'true') {
    const samples: Array<[string, string]> = [
      ['admin@amazoo.local', 'AmazooOps!2026'],
      ['orders@amazoo.local', 'AmazooOrder!2026'],
      ['catalog@amazoo.local', 'AmazooProd!2026'],
      ['finance@amazoo.local', 'AmazooFin!2026'],
      ['alex.customer@amazoo.local', 'AmazooShop!2026'],
      ['maria.customer@amazoo.local', 'AmazooShop!2026'],
      ['superadmin@amazoo.local', 'AmazooAdmin!2026'],
    ];
    let n = 0;
    for (const [email, readme] of samples) {
      const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (u && u.status === 'ACTIVE' && (await verifyPassword(readme, u.passwordHash))) {
        await db.update(users).set({ status: 'SUSPENDED' }).where(eq(users.id, u.id));
        await db.delete(sessions).where(eq(sessions.userId, u.id));
        n++;
      }
    }
    if (n) console.log(`[amazoo] suspended ${n} sample account(s) still on their public README password`);
  }
}

if (require.main === module) {
  ensureJudge()
    .then(async () => {
      const state = await getDbState();
      if (state.pglite) await state.pglite.close();
      if (state.pool) await state.pool.end();
      process.exit(0);
    })
    .catch((err) => {
      console.error('[amazoo] judge account', err instanceof Error ? err.message : err);
      process.exit(0);
    });
}
