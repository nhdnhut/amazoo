import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { processPaymentRefund } from '@/server/services/payment.service';

const schema = z.object({
  amountCents: z.number().int().min(1),
  reason: z.string().trim().min(3).max(500),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('payments:refund');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Valid refund amount and reason required.');

    const db = await getDb();
    const payment = await processPaymentRefund(
      db,
      id,
      parsed.data.amountCents,
      parsed.data.reason,
      { userId: actor.id, email: actor.email, role: actor.roles[0] || 'FINANCE', requestId }
    );
    return NextResponse.json({ payment });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
