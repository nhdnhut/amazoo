import { NextRequest, NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { paymentTransactions } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { listAdminPayments } from '@/server/services/payment.service';

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('payments:read');
    const status = req.nextUrl.searchParams.get('status') || undefined;
    const db = await getDb();
    const [payments, transactions] = await Promise.all([
      listAdminPayments(db, status),
      db
        .select()
        .from(paymentTransactions)
        .orderBy(desc(paymentTransactions.createdAt))
        .limit(80),
    ]);
    return NextResponse.json({ payments, transactions });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
