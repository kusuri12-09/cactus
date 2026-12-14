import type { Metadata } from 'next';
import { StoreProvider } from '@/components/StoreProvider';
import { getPublicCatalog } from '@/lib/catalog-server';
import { cloudConfigured } from '@/lib/supabase/server';
import './globals.css';

export const metadata: Metadata = {
  title: 'MOA',
  description: '학생들을 위한 문제집 플랫폼',
};
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const initialCatalog = cloudConfigured()
    ? await getPublicCatalog().catch(() => undefined)
    : undefined;
  return (
    <html lang="ko">
      <body>
        <StoreProvider initialCatalog={initialCatalog}>{children}</StoreProvider>
      </body>
    </html>
  );
}
