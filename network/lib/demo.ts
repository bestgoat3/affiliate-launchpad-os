import crypto from 'node:crypto';
import { q, tx } from './db';
import { hashPassword } from './auth';
import { ingestConversion } from './ledger';
import { shortCode } from './tracking';

// Demo data: clearly flagged with is_demo, never mixed into real totals, wiped in one click.
const NAMES = ['Jordan Rivers', 'Maya Chen', 'Andre Wallace', 'Priya Patel', 'Luis Romero', 'Tasha Brooks', 'Ken Okafor', 'Sofia Marin'];
const SOURCES = ['tiktok', 'instagram', 'youtube', 'email', 'facebook', 'x', 'threads', 'link-in-bio', 'direct', 'snapchat', 'google'];
const DEVICES: [string, string, string][] = [['mobile', 'iOS', 'Instagram'], ['mobile', 'Android', 'Chrome'], ['mobile', 'iOS', 'TikTok'], ['desktop', 'macOS', 'Safari'], ['desktop', 'Windows', 'Chrome']];
const STATES = ['US', 'US', 'US', 'US', 'CA', 'GB'];

function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

export async function seedDemo(): Promise<{ partners: number; clicks: number; conversions: number }> {
  await wipeDemo();
  const r = rng(42);
  const offers = await q(`select id, slug, gross_payout_cents, est_cvr from offers where visible order by sort limit 6`);
  if (!offers.length) await q(`select 1`);
  const pw = hashPassword('demo-password-123');
  let clicks = 0, conversions = 0;
  for (const [i, name] of NAMES.entries()) {
    const slug = 'demo-' + name.toLowerCase().split(' ')[0];
    const email = `${slug}@demo.invalid`;
    const cut = i % 3 === 0 ? 2500 : 3000;
    const partnerId = await tx(async (t) => {
      const u = (await t.query(`insert into users(email, name, role, password_hash, email_verified_at) values ($1,$2,'partner',$3,now()) returning id`, [email, name, pw]))[0];
      const p = (await t.query(`insert into partners(user_id, slug, display_name, email, status, cut_bps, tier, leaderboard_opt_in, is_demo, onboarding)
        values ($1,$2,$3,$4,'active',$5,$6,$7,true, jsonb_build_object('completed_at', now() - interval '40 days', 'agreement', jsonb_build_object('signed_at', now() - interval '40 days'))) returning id`,
        [u.id, slug, name, email, cut, ['Associate', 'Partner', 'Senior Partner'][i % 3], i % 2 === 0]))[0];
      return p.id as string;
    });
    const weight = 1.6 - i * 0.17;
    for (const o of offers.length ? offers : []) {
      const links: { id: string; sub: string | null }[] = [];
      for (const sub of [null, 'tiktok-bio', 'ig-story']) {
        const l = (await q(`insert into links(partner_id, offer_id, label, sub_slug, code, is_demo) values ($1,$2,$3,$4,$5,true) returning id`, [partnerId, o.id, sub ?? 'Main link', sub, shortCode()]))[0];
        links.push({ id: l.id, sub });
      }
      const n = Math.round((40 + r() * 160) * weight);
      for (let k = 0; k < n; k++) {
        const ago = Math.floor(Math.pow(r(), 1.4) * 60 * 86400);
        const [device, os, browser] = DEVICES[Math.floor(r() * DEVICES.length)];
        const link = links[Math.floor(r() * links.length)];
        const id = crypto.randomUUID();
        const src = link.sub === 'ig-story' ? 'instagram' : link.sub === 'tiktok-bio' ? 'tiktok' : SOURCES[Math.floor(r() * SOURCES.length)];
        await q(`insert into clicks(id, link_id, partner_id, offer_id, ts, ip_hash, device, os, browser, country, utm, is_unique, is_demo, source)
          values ($1,$2,$3,$4, now() - ($5 || ' seconds')::interval, $6,$7,$8,$9,$10,$11,$12,true,$13)`,
          [id, link.id, partnerId, o.id, String(ago), 'demo' + Math.floor(r() * 1e6), device, os, browser, STATES[Math.floor(r() * STATES.length)],
            JSON.stringify({ source: src }), r() > 0.15, src]);
        clicks++;
        if (r() < Math.min(0.05, Number(o.est_cvr)) * (link.sub === 'ig-story' ? 1.8 : 1)) {
          const statusRoll = r();
          const status = ago < 10 * 86400 ? 'pending' : statusRoll < 0.08 ? 'reversed' : 'approved';
          await ingestConversion({ source: 'demo', clickId: id, externalId: `demo-${id}`, status, occurredAt: new Date(Date.now() - ago * 1000 + 3600_000), isDemo: true });
          conversions++;
        }
      }
    }
  }
  // Demo applicants for the board.
  const stages = ['auto_scored', 'call_booked', 'call_done', 'auto_scored', 'waitlisted', 'call_booked'];
  for (const [i, st] of stages.entries()) {
    await q(`insert into applications(email, name, phone, country, state, resume_token, stage, score, score_reasons, flags, submitted_at, call_at, answers, is_demo)
      values ($1,$2,'+1555000000${i}','United States','CA',$3,$4,$5,$6,$7, now() - ($8 || ' hours')::interval, $9, $10, true)`,
      [`applicant${i}@demo.invalid`, ['Rae Thompson', 'Marcus Lee', 'Dana Ortiz', 'Chris Bell', 'Nia Grant', 'Omar Haddad'][i], crypto.randomBytes(12).toString('hex'), st,
        [82, 74, 68, 55, 41, 77][i], JSON.stringify(['Audience 42,000 followers (24/30)', 'Niche fits live offers: personal finance']), JSON.stringify(i === 4 ? ['Views far above followers. Check the profile'] : []),
        String(6 + i * 9), st === 'call_booked' ? new Date(Date.now() + (i + 1) * 3600_000 * 20).toISOString() : null,
        JSON.stringify({ socials: [{ platform: 'TikTok', handle: '@demo' + i, followers: 12000 + i * 9000, avg_views: 3000 + i * 800 }], niche: 'personal finance', hours_per_week: 6 + i, why: 'I teach my audience how to build business credit.' })]);
  }
  return { partners: NAMES.length, clicks, conversions };
}

export async function wipeDemo(): Promise<void> {
  await q(`delete from fraud_flags where partner_id in (select id from partners where is_demo)`);
  await q(`delete from conversions where is_demo`);
  await q(`delete from applications where is_demo`);
  const users = await q(`select user_id from partners where is_demo`);
  await q(`delete from partners where is_demo`);
  if (users.length) await q(`delete from users where id = any($1::uuid[])`, [users.map((u) => u.user_id).filter(Boolean)]);
}
