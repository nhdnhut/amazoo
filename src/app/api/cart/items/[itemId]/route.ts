import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import {
  GUEST_CART_COOKIE_NAME,
  getCurrentUser,
  getRequestMeta,
  handleApiError,
} from '@/server/auth/guards';
import { removeCartItem, updateCartItemQuantity } from '@/server/services/cart.service';
import { ValidationError } from '@/server/errors';

const patchSchema = z.object({
  quantity: z.number().int().min(0).max(99),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await getCurrentUser();
    const guestToken = req.cookies.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
    const { itemId } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid quantity.');

    const db = await getDb();
    const cart = await updateCartItemQuantity(
      db,
      { userId: user?.id ?? null, guestToken },
      itemId,
      parsed.data.quantity
    );
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await getCurrentUser();
    const guestToken = req.cookies.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
    const { itemId } = await context.params;
    const db = await getDb();
    const cart = await removeCartItem(
      db,
      { userId: user?.id ?? null, guestToken },
      itemId
    );
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
