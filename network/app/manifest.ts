import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Noblevant',
    short_name: 'Noblevant',
    description: 'The private creator network for finance offers.',
    start_url: '/app',
    scope: '/',
    display: 'standalone',
    background_color: '#F7F5F2',
    theme_color: '#0E0B1A',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}
