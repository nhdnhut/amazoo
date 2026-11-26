import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

function matchesMagicBytes(buf: Buffer, mime: string): boolean {
  if (mime === 'image/png') {
    return buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  if (mime === 'image/svg+xml') {
    const text = buf.toString('utf8', 0, Math.min(buf.length, 512)).toLowerCase();
    return text.includes('<svg') && !text.includes('<script');
  }
  return false;
}

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('products:write');
    const formData = await req.formData();
    const file = formData.get('file');
    if (!file || !(file instanceof File)) {
      throw new ValidationError('Missing image file upload.');
    }

    const ext = ALLOWED_MIME_EXT[file.type];
    if (!ext) {
      throw new ValidationError('Only PNG, JPEG, WEBP, or sanitized SVG images are permitted.');
    }
    if (file.size > MAX_BYTES) {
      throw new ValidationError('Image exceeds maximum 5MB file size limit.');
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (!matchesMagicBytes(buffer, file.type)) {
      throw new ValidationError('Uploaded file failed binary signature verification.');
    }

    const uploadsDir = path.resolve(process.cwd(), 'public/uploads');
    await fs.mkdir(uploadsDir, { recursive: true });
    const filename = `${crypto.randomUUID()}.${ext}`;
    await fs.writeFile(path.join(uploadsDir, filename), buffer);

    return NextResponse.json({ url: `/uploads/${filename}` }, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
