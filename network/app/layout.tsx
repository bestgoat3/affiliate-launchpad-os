import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono, Instrument_Serif } from 'next/font/google';
import './globals.css';
import { brand } from '@/lib/settings';
import { swr } from '@/lib/swr';
import HydrationGate from '@/components/HydrationGate';
import GlitchReporter from '@/components/GlitchReporter';
import StaleDeployGuard from '@/components/StaleDeployGuard';
import ActionWatchdog from '@/components/ActionWatchdog';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' });
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: 'italic', variable: '--font-serif', display: 'swap' });

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const b = await swr('brand', brand, { ttlMs: 60_000, timeoutMs: 3000, fallback: () => ({ name: 'Noblevant' }) as Awaited<ReturnType<typeof brand>> }).catch(() => ({ name: 'Noblevant' }) as { name: string });
  const title = `${b.name}: the private creator network for finance offers`;
  // Site-wide default stays neutral (creator pages inherit it and must never mention payouts). The landing page sets its own.
  const description = 'A private creator network for vetted finance offers, with tracked links and live reporting.';
  return {
    metadataBase: new URL((process.env.APP_URL ?? 'http://localhost:3100').replace(/\/$/, '')),
    title: { default: title, template: `%s · ${b.name}` },
    description,
    applicationName: b.name,
    // Full favicon set so Chrome/Safari/Edge tabs, bookmarks and home screens show the N monogram.
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
        { url: '/icon.svg', type: 'image/svg+xml' },
        { url: '/icon-32.png', sizes: '32x32', type: 'image/png' },
        { url: '/icon-48.png', sizes: '48x48', type: 'image/png' },
        { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
      other: [{ rel: 'mask-icon', url: '/safari-pinned-tab.svg', color: '#5B2EFF' }],
    },
    appleWebApp: { title: b.name, statusBarStyle: 'default' },
    // iOS Safari otherwise rewrites phone numbers/dates into links before React hydrates (hydration mismatch).
    formatDetection: { telephone: false, date: false, email: false, address: false },
    openGraph: { title, description, siteName: b.name, type: 'website', images: [{ url: '/og.png', width: 1200, height: 630, alt: `${b.name}: get paid like a partner, not a promo code` }] },
    twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
  };
}
export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#F7F5F2' }, { media: '(prefers-color-scheme: dark)', color: '#0E0B1A' }],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${mono.variable} ${serif.variable}`}>
      <body>
        <GlitchReporter />
        <StaleDeployGuard />
        <ActionWatchdog />
        <HydrationGate>{children}</HydrationGate>
      </body>
    </html>
  );
}
