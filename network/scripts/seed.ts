// Usage:
//   OWNER_EMAIL=you@yourbrand.com OWNER_PASSWORD='...' npm run seed      -> creates/updates the owner login + demo data
//   npm run seed -- --no-demo                                           -> owner only
//   npm run reset-demo                                                  -> wipes demo data
import { q, one, closeDb } from '../lib/db';
import { hashPassword, passwordProblem } from '../lib/auth';
import { seedDemo, wipeDemo } from '../lib/demo';

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--wipe-demo')) { await wipeDemo(); console.log('Demo data wiped.'); return; }
  const email = process.env.OWNER_EMAIL?.toLowerCase();
  const pw = process.env.OWNER_PASSWORD;
  if (email && pw) {
    const prob = passwordProblem(pw);
    if (prob) throw new Error(`OWNER_PASSWORD: ${prob}`);
    await q(`insert into users(email, name, role, password_hash, email_verified_at) values ($1,'Owner','owner',$2,now())
      on conflict (email) do update set password_hash=excluded.password_hash, role='owner'`, [email, hashPassword(pw)]);
    console.log(`Owner login ready: ${email}`);
  } else if (!(await one(`select 1 from users where role='owner'`))) {
    console.log('No owner yet. Set OWNER_EMAIL and OWNER_PASSWORD and run `npm run seed` again.');
  }
  if (!args.includes('--no-demo')) {
    const r = await seedDemo();
    console.log(`Demo data: ${r.partners} partners, ${r.clicks} clicks, ${r.conversions} conversions (all flagged is_demo).`);
    console.log('Demo partner login: demo-jordan@demo.invalid / demo-password-123');
  }
}
main().then(() => closeDb()).then(() => process.exit(0)).catch(async (e) => { console.error(e); await closeDb().catch(() => undefined); process.exit(1); });
