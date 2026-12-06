import type { Metadata } from 'next';
import { StoreProvider } from '@/components/StoreProvider';
import 'katex/dist/katex.min.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'MOA',
  description: '학생들을 위한 문제집 플랫폼 MOA.',
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
