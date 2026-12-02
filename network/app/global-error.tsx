'use client';
import { useSelfHeal } from '@/components/useSelfHeal';

// Last-resort boundary (root layout failed): no app CSS is guaranteed here, so styles are inline.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Heals silently first (retry, then refresh + retry); the fallback below only shows if both fail.
  const show = useSelfHeal(error, reset);
  if (!show) return <html lang="en"><body style={{ margin: 0, minHeight: '100vh', background: '#F7F5F2' }} /></html>;
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F7F5F2', color: '#0E0B1A', fontFamily: '-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif' }}>
        <div style={{ maxWidth: 420, padding: 32, textAlign: 'center', background: 'rgba(255,255,255,.75)', border: '1px solid #ECE8F5', borderRadius: 24 }}>
          <div style={{ width: 44, height: 44, margin: '0 auto', borderRadius: 12, background: '#0E0B1A', color: '#F7F5F2', display: 'grid', placeItems: 'center', fontWeight: 700 }}>N</div>
          <h1 style={{ fontSize: 20, margin: '20px 0 8px' }}>Something went wrong</h1>
          <p style={{ fontSize: 14, color: '#5E5873', margin: 0 }}>Reloading usually fixes it. Your data is safe.</p>
          <div style={{ marginTop: 24, display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button onClick={() => window.location.reload()} style={{ background: '#5B2EFF', color: '#fff', border: 0, borderRadius: 999, padding: '12px 22px', fontWeight: 600, fontSize: 15 }}>Reload</button>
            <button onClick={() => reset()} style={{ background: 'transparent', color: '#0E0B1A', border: '1px solid #D9D4E8', borderRadius: 999, padding: '12px 22px', fontWeight: 600, fontSize: 15 }}>Try again</button>
          </div>
        </div>
      </body>
    </html>
  );
}
