import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { brands } from '@/db/schema';
import { slugify } from '@/lib/format';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ConflictError, ValidationError } from '@/server/errors';

const schema = z.object({
  name: z.string().trim().min(2).max(140),
  slug: z.string().trim().optional(),
  description: z.string().max(1000).optional().nullable(),
  logoUrl: z.string().max(500).optional().nullable(),
  isActive: z.boolean().default(true),
});

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('brands:manage');
    const db = await getDb();
    const rows = await db.select().from(brands).orderBy(asc(brands.name));
    return NextResponse.json({ brands: rows });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('brands:manage');
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid brand payload.');

    const slug = slugify(parsed.data.slug || parsed.data.name);
    const db = await getDb();
    const [existing] = await db.select({ id: brands.id }).from(brands).where(eq(brands.slug, slug)).limit(1);
    if (existing) throw new ConflictError(`Brand '${slug}' already exists.`);

    const [created] = await db
      .insert(brands)
      .values({ ...parsed.data, slug, description: parsed.data.description ?? null, logoUrl: parsed.data.logoUrl ?? null })
      .returning();
    return NextResponse.json({ brand: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
