import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import {
  GUEST_CART_COOKIE_NAME,
  getCurrentUser,
  getRequestMeta,
  handleApiError,
} from '@/server/auth/guards';
import { getCartSummary } from '@/server/services/cart.service';
import { validateAndCalculatePromotion } from '@/server/services/promotion.service';

const schema = z.object({
  shippingMethod: z.enum(['STANDARD', 'EXPRESS', 'NEXT_DAY']).default('STANDARD'),
  promoCode: z.string().optional().nullable(),
});

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await getCurrentUser();
    const guestToken = req.cookies.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    const shippingMethod = parsed.success ? parsed.data.shippingMethod : 'STANDARD';

    const db = await getDb();
    const summary = await getCartSummary(
      db,
      { userId: user?.id ?? null, guestToken },
      shippingMethod
    );

    if (parsed.success && parsed.data.promoCode) {
      const promoEval = await validateAndCalculatePromotion(
        db,
        parsed.data.promoCode,
        summary.subtotalCents,
        summary.items.map((i) => ({
          productId: i.productId,
          categoryId: i.categoryId,
          lineTotalCents: i.lineTotalCents,
        }))
      );
      if (promoEval.error) {
        return NextResponse.json({ cart: summary, promoError: promoEval.error });
      }
    }

    return NextResponse.json({ cart: summary });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
