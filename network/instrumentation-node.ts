import { startScheduler } from './lib/scheduler';

export function startNodeJobs(): void {
  if (process.env.DISABLE_SCHEDULER === '1') return;
  startScheduler();
  // Warm the company logo cache in the background, shortly after boot and then daily. Never blocks requests.
  if (process.env.DISABLE_LOGO_WARM !== '1') {
    const warm = () => import('./lib/logo-fetch').then((m) => m.warmLogos()).catch(() => undefined);
    setTimeout(warm, 15_000).unref?.();
    setInterval(warm, 24 * 3600_000).unref?.();
  }
}
