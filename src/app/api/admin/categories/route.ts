import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { categories } from '@/db/schema';
import { slugify } from '@/lib/format';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ConflictError, ValidationError } from '@/server/errors';

const schema = z.object({
  name: z.string().trim().min(2).max(140),
  slug: z.string().trim().optional(),
  parentId: z.string().uuid().nullable().optional(),
  description: z.string().max(1000).optional().nullable(),
  imageUrl: z.string().max(500).optional().nullable(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('categories:manage');
    const db = await getDb();
    const rows = await db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
    return NextResponse.json({ categories: rows });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('categories:manage');
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid category payload.');

    const slug = slugify(parsed.data.slug || parsed.data.name);
    const db = await getDb();
    const [existing] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).limit(1);
    if (existing) throw new ConflictError(`Category slug '${slug}' already exists.`);

    const [created] = await db
      .insert(categories)
      .values({
        name: parsed.data.name,
        slug,
        parentId: parsed.data.parentId ?? null,
        description: parsed.data.description ?? null,
        imageUrl: parsed.data.imageUrl || '/images/categories/electronics.jpg',
        sortOrder: parsed.data.sortOrder,
        isActive: parsed.data.isActive,
      })
      .returning();

    return NextResponse.json({ category: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
