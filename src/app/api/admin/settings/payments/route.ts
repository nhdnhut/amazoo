import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { listAdminPaymentSettings } from '@/server/services/payment.service';

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('payments:configure');
    const db = await getDb();
    const data = await listAdminPaymentSettings(db);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
