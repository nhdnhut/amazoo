import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { addresses } from '@/db/schema';
import { getCurrentUser, getRequestMeta, handleApiError } from '@/server/auth/guards';
import { getShippingConfig } from '@/server/services/cart.service';
import { listCheckoutPaymentMethods } from '@/server/services/payment.service';

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    const user = await getCurrentUser();
    const db = await getDb();
    const [paymentMethods, shippingConfig] = await Promise.all([
      listCheckoutPaymentMethods(db),
      getShippingConfig(db),
    ]);

    const savedAddresses = user
      ? await db
          .select()
          .from(addresses)
          .where(eq(addresses.userId, user.id))
          .orderBy(desc(addresses.isDefault), desc(addresses.createdAt))
      : [];

    return NextResponse.json({
      paymentMethods,
      shippingConfig,
      savedAddresses,
      user: user
        ? { id: user.id, name: user.name, email: user.email, phone: user.phone }
        : null,
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
