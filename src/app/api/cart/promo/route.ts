import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import {
  GUEST_CART_COOKIE_NAME,
  getCurrentUser,
  getRequestMeta,
  handleApiError,
} from '@/server/auth/guards';
import { applyCartPromoCode } from '@/server/services/cart.service';
import { ValidationError } from '@/server/errors';

const schema = z.object({ code: z.string().trim().min(1).max(64) });

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await getCurrentUser();
    const guestToken = req.cookies.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Promotion code is required.');

    const db = await getDb();
    const cart = await applyCartPromoCode(
      db,
      { userId: user?.id ?? null, guestToken },
      parsed.data.code
    );
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await getCurrentUser();
    const guestToken = req.cookies.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
    const db = await getDb();
    const cart = await applyCartPromoCode(
      db,
      { userId: user?.id ?? null, guestToken },
      null
    );
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
