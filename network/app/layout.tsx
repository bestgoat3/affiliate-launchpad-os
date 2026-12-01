import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono, Instrument_Serif } from 'next/font/google';
import './globals.css';
import { brand } from '@/lib/settings';
import StaleDeployGuard from '@/components/StaleDeployGuard';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' });
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: 'italic', variable: '--font-serif', display: 'swap' });

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const b = await brand().catch(() => ({ name: 'Noblevant' }) as { name: string });
  return {
    title: { default: `${b.name}: the private creator network for finance offers`, template: `%s · ${b.name}` },
    description: 'Promote vetted finance offers with your own tracked links, see your exact net payout, and get paid on a clear schedule.',
    icons: { icon: '/brand-mark.svg' },
    // iOS Safari otherwise rewrites phone numbers/dates into links before React hydrates (hydration mismatch).
    formatDetection: { telephone: false, date: false, email: false, address: false },
    openGraph: { title: `${b.name}: the private creator network for finance offers`, siteName: b.name, type: 'website' },
  };
}
export const viewport: Viewport = { themeColor: '#F7F5F2', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${mono.variable} ${serif.variable}`}>
      <body>
        <StaleDeployGuard />
        {children}
      </body>
    </html>
  );
}
