import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

const updateSchema = z.object({
  name: z.string().trim().min(2).max(160),
  phone: z.string().trim().max(40).optional().nullable(),
  preferences: z.record(z.string(), z.unknown()).optional(),
});

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    return NextResponse.json({ profile: user });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message || 'Invalid profile update.');
    }

    const db = await getDb();
    const [updated] = await db
      .update(users)
      .set({
        name: parsed.data.name,
        phone: parsed.data.phone ?? null,
        preferences: parsed.data.preferences
          ? { ...(user.preferences ?? {}), ...parsed.data.preferences }
          : user.preferences,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();

    return NextResponse.json({
      profile: {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        phone: updated.phone,
        preferences: updated.preferences,
      },
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
