import type { Metadata } from 'next';
import './globals.css';
import { StoreProvider } from '@/components/providers/store-provider';
import { getCurrentUser } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'Amazoo — Online Shopping for Electronics, Computers, Home & More',
    template: '%s | Amazoo',
  },
  description:
    'Modern online marketplace and retail platform with real-time inventory, multi-method checkout, and enterprise operations.',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F3F4F6] text-slate-900 antialiased">
        <StoreProvider initialUser={user}>{children}</StoreProvider>
      </body>
    </html>
  );
}
