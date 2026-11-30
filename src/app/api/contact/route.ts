import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { supportInquiries } from '@/db/schema';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { createNotificationAndEmit } from '@/server/services/realtime.service';

const schema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().email(),
  orderNumber: z.string().trim().max(40).optional(),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(3000),
});

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message || 'Please complete all fields.');
    }
    const db = await getDb();
    const [inquiry] = await db
      .insert(supportInquiries)
      .values({
        name: parsed.data.name,
        email: parsed.data.email.toLowerCase(),
        orderNumber: parsed.data.orderNumber || null,
        subject: parsed.data.subject,
        message: parsed.data.message,
      })
      .returning();

    await createNotificationAndEmit(db, {
      audience: 'ADMIN',
      type: 'CUSTOMER_REGISTERED',
      title: `Support Inquiry: ${inquiry.subject}`,
      body: `From ${inquiry.name} (${inquiry.email})`,
      linkUrl: '/admin/notifications',
    });

    return NextResponse.json({ inquiry }, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
