import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { verifySameOrigin } from '@/lib/security/csrf';
import { signOrderReceiptToken } from '@/lib/security/crypto';
import { checkRateLimit, extractClientIp } from '@/lib/security/rate-limit';
import {
  GUEST_CART_COOKIE_NAME,
  getCurrentUser,
  getRequestMeta,
  handleApiError,
} from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { placeOrder } from '@/server/services/order.service';

const placeOrderSchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
  customerName: z.string().trim().min(2, 'Customer name is required').max(160),
  customerEmail: z.string().trim().email('Valid email is required'),
  customerPhone: z.string().trim().min(6, 'Phone number is required').max(40),
  shippingAddress: z.object({
    fullName: z.string().trim().min(2).max(160),
    phone: z.string().trim().min(6).max(40),
    province: z.string().trim().min(2).max(120),
    district: z.string().trim().min(2).max(120),
    ward: z.string().trim().min(1).max(120),
    streetAddress: z.string().trim().min(3).max(255),
    deliveryInstructions: z.string().max(500).optional().nullable(),
  }),
  saveAddressToAccount: z.boolean().optional(),
  shippingMethod: z.enum(['STANDARD', 'EXPRESS', 'NEXT_DAY']),
  paymentMethod: z.string().trim().min(2).max(32),
  promoCode: z.string().trim().max(64).optional().nullable(),
  directItems: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        quantity: z.number().int().min(1).max(99),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest) {
  const { requestId, ipAddress } = await getRequestMeta();
  try {
    if (!verifySameOrigin(req)) {
      throw new ValidationError('Invalid request origin.');
    }
    const rl = checkRateLimit(`checkout:${extractClientIp(req.headers)}`, 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many checkout requests.' }, { status: 429 });
    }

    const body = await req.json();
    const parsed = placeOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message || 'Please complete all required checkout fields.',
        parsed.error.flatten()
      );
    }

    const user = await getCurrentUser();
    const guestToken = req.cookies.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
    const db = await getDb();

    const result = await placeOrder(db, parsed.data, {
      userId: user?.id ?? null,
      guestToken,
      requestId,
      ipAddress,
    });

    const receiptToken = signOrderReceiptToken(result.order.id);
    return NextResponse.json(
      { ...result, receiptToken },
      { status: result.idempotentReplay ? 200 : 201 }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
