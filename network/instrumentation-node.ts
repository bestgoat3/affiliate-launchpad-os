import { startScheduler } from './lib/scheduler';

export function startNodeJobs(): void {
  if (process.env.DISABLE_SCHEDULER === '1') return;
  startScheduler();
}
