import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { generateSecureToken } from '@/lib/security/crypto';
import {
  GUEST_CART_COOKIE_NAME,
  getCurrentUser,
  getRequestMeta,
  handleApiError,
} from '@/server/auth/guards';
import { addCartItem } from '@/server/services/cart.service';
import { ValidationError } from '@/server/errors';

const schema = z.object({
  variantId: z.string().uuid(),
  quantity: z.number().int().min(1).max(99).default(1),
});

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await getCurrentUser();
    let guestToken = req.cookies.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
    let shouldSetGuestCookie = false;
    if (!user && !guestToken) {
      guestToken = generateSecureToken(24);
      shouldSetGuestCookie = true;
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Valid variantId and quantity (1-99) are required.');
    }

    const db = await getDb();
    const cart = await addCartItem(
      db,
      { userId: user?.id ?? null, guestToken },
      parsed.data
    );

    const response = NextResponse.json({ cart });
    if (shouldSetGuestCookie && guestToken) {
      response.cookies.set(GUEST_CART_COOKIE_NAME, guestToken, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 30 * 24 * 60 * 60,
      });
    }
    return response;
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
