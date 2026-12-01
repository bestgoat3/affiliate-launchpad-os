// Runs once when the Node server starts (Railway: one process). Starts the in-process job scheduler:
// hourly at :05 and daily at 07:00 America/Los_Angeles. Every run is claimed under a Postgres advisory
// lock with a per-period row, so nothing can double-send. Set DISABLE_SCHEDULER=1 to turn it off.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startNodeJobs } = await import('./instrumentation-node');
    startNodeJobs();
  }
}
