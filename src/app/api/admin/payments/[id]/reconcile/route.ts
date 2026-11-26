import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { reconcileBankTransfer } from '@/server/services/payment.service';

const schema = z.object({
  note: z.string().trim().min(3, 'Reconciliation note is required').max(500),
  bankRef: z.string().trim().max(120).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('payments:reconcile');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError(parsed.error.errors[0]?.message || 'Note is required.');

    const db = await getDb();
    const payment = await reconcileBankTransfer(
      db,
      id,
      { userId: actor.id, email: actor.email, role: actor.roles[0] || 'FINANCE', requestId },
      parsed.data.note,
      parsed.data.bankRef
    );
    return NextResponse.json({ payment });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
