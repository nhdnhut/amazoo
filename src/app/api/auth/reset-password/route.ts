import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { resetPasswordWithToken } from '@/server/services/auth.service';
import { ValidationError } from '@/server/errors';

const schema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Valid token and password (min 8 chars) required.');
    const db = await getDb();
    await resetPasswordWithToken(db, parsed.data.token, parsed.data.newPassword);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
