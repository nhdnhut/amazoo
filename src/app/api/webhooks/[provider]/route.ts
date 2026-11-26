import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { processProviderWebhook } from '@/server/services/payment.service';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const { provider } = await context.params;
    const rawBody = await req.text();
    const headersMap: Record<string, string | undefined> = {};
    req.headers.forEach((v, k) => {
      headersMap[k.toLowerCase()] = v;
    });

    const db = await getDb();
    const result = await processProviderWebhook(db, provider, rawBody, headersMap);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
