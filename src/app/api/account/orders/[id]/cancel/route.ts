import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { cancelCustomerOrder } from '@/server/services/order.service';
import { ValidationError } from '@/server/errors';

const schema = z.object({ reason: z.string().trim().min(3).max(500) });

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Please provide a cancellation reason.');
    const db = await getDb();
    const order = await cancelCustomerOrder(db, id, user.id, parsed.data.reason);
    return NextResponse.json({ order });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
