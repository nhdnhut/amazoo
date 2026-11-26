import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { getSearchSuggestions } from '@/server/services/catalog.service';

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const q = req.nextUrl.searchParams.get('q') || '';
    const db = await getDb();
    const suggestions = await getSearchSuggestions(db, q);
    return NextResponse.json(suggestions);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
