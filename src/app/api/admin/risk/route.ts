import { NextRequest, NextResponse } from 'next/server';
import { inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { orders } from '@/db/schema';
import { noosguard, NoosGuardError, noosguardModes, type NgMode } from '@/lib/noosguard/server';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';

/** NoosGuard risk panel data for the Amazoo admin, enriched with Amazoo orders. */
export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('payments:read');
    const modes = noosguardModes();
    if (!modes.length) return NextResponse.json({ configured: false, modes });
    const asked = req.nextUrl.searchParams.get('mode') as NgMode | null;
    const mode: NgMode = asked && modes.includes(asked) ? asked : modes[0];
    const overview = await noosguard.riskOverview(mode);

    // Link NoosGuard sessions to Amazoo orders (orderRef = Amazoo order number).
    const refs = [...new Set([...overview.reviewQueue, ...overview.recent].map((s) => s.order_ref))];
    const db = await getDb();
    const rows = refs.length
      ? await db.select({ id: orders.id, orderNumber: orders.orderNumber, status: orders.paymentStatus }).from(orders).where(inArray(orders.orderNumber, refs))
      : [];
    const byRef = Object.fromEntries(rows.map((r) => [r.orderNumber, { id: r.id, status: r.status }]));
    return NextResponse.json({
      configured: true,
      modes,
      mode,
      consoleUrl: `${(process.env.NEXT_PUBLIC_NOOSGUARD_URL || process.env.NOOSGUARD_URL || '').replace(/\/$/, '')}/admin`,
      overview,
      orders: byRef,
    });
  } catch (err) {
    if (err instanceof NoosGuardError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status >= 500 ? 502 : err.status });
    }
    return handleApiError(err, requestId);
  }
}
