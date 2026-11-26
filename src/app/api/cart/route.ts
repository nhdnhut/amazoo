import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import {
  GUEST_CART_COOKIE_NAME,
  getCurrentUser,
  getRequestMeta,
  handleApiError,
} from '@/server/auth/guards';
import { getCartSummary } from '@/server/services/cart.service';

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await getCurrentUser();
    const guestToken = req.cookies.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
    const shippingMethod =
      (req.nextUrl.searchParams.get('shippingMethod') as 'STANDARD' | 'EXPRESS' | 'NEXT_DAY') ||
      'STANDARD';

    const db = await getDb();
    const cart = await getCartSummary(
      db,
      { userId: user?.id ?? null, guestToken },
      shippingMethod
    );
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
