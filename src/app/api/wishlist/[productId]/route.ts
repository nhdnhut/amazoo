import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { wishlistItems, wishlists } from '@/db/schema';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ productId: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const { productId } = await context.params;
    const db = await getDb();
    const [wl] = await db
      .select()
      .from(wishlists)
      .where(eq(wishlists.userId, user.id))
      .limit(1);
    if (wl) {
      await db
        .delete(wishlistItems)
        .where(and(eq(wishlistItems.wishlistId, wl.id), eq(wishlistItems.productId, productId)));
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
