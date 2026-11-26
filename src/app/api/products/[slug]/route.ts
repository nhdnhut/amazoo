import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { getProductBySlug } from '@/server/services/catalog.service';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const { slug } = await context.params;
    const db = await getDb();
    const product = await getProductBySlug(db, slug);
    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
