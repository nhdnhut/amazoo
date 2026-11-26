import React from 'react';
import { getDb } from '@/db';
import { getAppMode } from '@/lib/env';
import { getCategoryTree } from '@/server/services/catalog.service';
import { StoreHeader } from '@/components/store/store-header';
import { StoreFooter } from '@/components/store/store-footer';

export const dynamic = 'force-dynamic';

export default async function StoreLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const db = await getDb();
  const categories = await getCategoryTree(db);
  const appMode = getAppMode();

  return (
    <div className="flex min-h-screen flex-col">
      <StoreHeader categories={categories} />
      <main className="flex-1">{children}</main>
      <StoreFooter appMode={appMode} />
    </div>
  );
}
