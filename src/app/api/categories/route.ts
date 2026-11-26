import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { getCategoryTree, listBrands } from '@/server/services/catalog.service';

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    const db = await getDb();
    const [categories, brands] = await Promise.all([
      getCategoryTree(db),
      listBrands(db),
    ]);
    return NextResponse.json({ categories, brands });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
