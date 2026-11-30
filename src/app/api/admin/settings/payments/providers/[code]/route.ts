import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { updateAdminPaymentProvider } from '@/server/services/payment.service';

const schema = z.object({
  displayName: z.string().trim().min(2).max(120).optional(),
  isEnabled: z.boolean().optional(),
  mode: z.enum(['UNCONFIGURED', 'DEVELOPMENT_MOCK', 'SANDBOX', 'PRODUCTION']).optional(),
  instructions: z.string().max(1000).nullable().optional(),
  supportedCurrencies: z.array(z.string()).optional(),
  publicConfig: z.record(z.string(), z.unknown()).optional(),
  secretConfig: z.record(z.string(), z.string()).optional(),
});

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('payments:configure');
    const { code } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid payment provider configuration.');

    const db = await getDb();
    const provider = await updateAdminPaymentProvider(db, code, parsed.data, {
      userId: actor.id,
      email: actor.email,
      role: actor.roles[0] || 'SUPER_ADMIN',
      requestId,
    });
    return NextResponse.json({
      provider: {
        id: provider.id,
        code: provider.code,
        displayName: provider.displayName,
        isEnabled: provider.isEnabled,
        mode: provider.mode,
        instructions: provider.instructions,
        supportedCurrencies: provider.supportedCurrencies,
        publicConfig: provider.publicConfig,
      },
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
