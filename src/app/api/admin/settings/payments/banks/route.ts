import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { createOrUpdateBankAccount } from '@/server/services/payment.service';

const schema = z.object({
  bankCode: z.string().trim().min(2).max(32),
  napasBin: z.string().trim().min(4).max(16),
  bankName: z.string().trim().min(2).max(160),
  accountNumber: z.string().trim().min(4).max(64),
  accountHolderName: z.string().trim().min(2).max(160),
  branch: z.string().max(160).optional().nullable(),
  currency: z.string().default('VND'),
  enableVietQr: z.boolean().default(true),
  isActive: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('payments:configure');
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message || 'Invalid bank account details.');

    const db = await getDb();
    const bankAccount = await createOrUpdateBankAccount(db, parsed.data, {
      userId: actor.id,
      email: actor.email,
      role: actor.roles[0] || 'SUPER_ADMIN',
      requestId,
    });
    return NextResponse.json({ bankAccount }, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
