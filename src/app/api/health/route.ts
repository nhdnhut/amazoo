import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getDbState } from '@/db';
import { getAppMode } from '@/lib/env';

export async function GET() {
  try {
    const state = await getDbState();
    await state.db.execute(sql`SELECT 1`);
    return NextResponse.json({
      status: 'ok',
      service: 'amazoo-commerce',
      mode: getAppMode(),
      driver: state.driver,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: 'degraded',
        error: err instanceof Error ? err.message : 'Database connectivity failed',
      },
      { status: 503 }
    );
  }
}
