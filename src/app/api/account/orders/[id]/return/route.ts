import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { requestCustomerReturn } from '@/server/services/order.service';
import { ValidationError } from '@/server/errors';

const schema = z.object({ reason: z.string().trim().min(5).max(1000) });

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
    if (!parsed.success) throw new ValidationError('Please describe the return reason.');
    const db = await getDb();
    const order = await requestCustomerReturn(db, id, user.id, parsed.data.reason);
    return NextResponse.json({ order });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
