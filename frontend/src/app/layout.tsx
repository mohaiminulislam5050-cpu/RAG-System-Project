import type { Metadata } from 'next';
import { UploadStateProvider } from '@/components/UploadStateProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Ask My Doc',
  description: 'Enterprise RAG AI System',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased">
        <UploadStateProvider>{children}</UploadStateProvider>
      </body>
    </html>
  );
}
