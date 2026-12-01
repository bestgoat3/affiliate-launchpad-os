// Creator onboarding profile: the questions we ask invited creators, tailored to finance offers.
// Answers autosave to invites.profile while the creator types, and move to the partner on account creation.

export const PLATFORMS = [
  { id: 'instagram', label: 'Instagram', url: (h: string) => `https://instagram.com/${h}` },
  { id: 'tiktok', label: 'TikTok', url: (h: string) => `https://www.tiktok.com/@${h}` },
  { id: 'youtube', label: 'YouTube', url: (h: string) => `https://www.youtube.com/@${h}` },
  { id: 'facebook', label: 'Facebook', url: (h: string) => `https://facebook.com/${h}` },
  { id: 'x', label: 'X', url: (h: string) => `https://x.com/${h}` },
  { id: 'threads', label: 'Threads', url: (h: string) => `https://www.threads.net/@${h}` },
  { id: 'snapchat', label: 'Snapchat', url: (h: string) => `https://snapchat.com/add/${h}` },
  { id: 'other', label: 'Other', url: (h: string) => (/^https?:\/\//.test(h) ? h : '') },
] as const;
export type PlatformId = typeof PLATFORMS[number]['id'];

export const CONTENT_STYLES = ['Lives', 'Short-form video', 'Long-form video', 'Stories', 'Email list', 'Paid ads', 'Podcast', 'Community / group chat'];
export const EXPERIENCE = ['New to affiliate marketing', 'Some experience (first commissions)', 'Experienced (consistent monthly earnings)', 'Professional (full-time)'];
export const AGE_RANGES = ['18–24', '25–34', '35–44', '45–54', '55+', 'Mixed'];
export const US_STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');

export interface Social { platform: PlatformId; handle: string; url: string; followers: number | null; avg_views: number | null }
export interface CreatorProfile {
  legal_name?: string; display_name?: string; phone?: string; country?: string; state?: string;
  socials?: Social[]; primary_platform?: PlatformId | '';
  niche?: string; audience_age?: string[]; audience_location?: string; interests?: string; content_styles?: string[];
  experience?: string; networks_used?: string; offer_categories?: string[]; hours_per_week?: number | null; goal_90d?: string;
  photo?: 'uploaded' | 'skipped';
  sms_opt_in?: boolean;
}

export const STEPS = [
  { id: 'about', title: 'About you', blurb: 'The basics, so payouts and paperwork match.' },
  { id: 'socials', title: 'Your platforms', blurb: 'Where your audience is. Instagram first.' },
  { id: 'audience', title: 'Your audience', blurb: 'Who watches you, so we match the right offers.' },
  { id: 'goals', title: 'Experience and goals', blurb: 'So your first 90 days are planned around you.' },
  { id: 'photo', title: 'Profile photo', blurb: 'Shown on your dashboard and creator page.' },
  { id: 'account', title: 'Create your login', blurb: 'Last step before your partner setup.' },
] as const;
export type StepId = typeof STEPS[number]['id'];

const clean = (v: unknown, max = 200) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

/** "12.5k" / "1,200" / "2M" -> integer; empty -> null. */
export function parseCount(v: unknown): number | null {
  const s = clean(v, 30).toLowerCase().replace(/[,\s+]/g, '');
  if (!s) return null;
  const m = s.match(/^(\d+(?:\.\d+)?)([km])?$/);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : 1);
  return Number.isFinite(n) && n < 1e10 ? Math.round(n) : null;
}

export function normalizeHandle(platform: PlatformId, raw: string): string {
  let h = clean(raw, 300);
  if (platform === 'other') return h;
  h = h.replace(/^https?:\/\/(www\.)?[^/]+\/(add\/)?/i, '').replace(/[/?#].*$/, '').replace(/^@/, '');
  return h.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 60);
}

/** Read one step's fields from a form; returns a partial profile (only that step's keys). */
export function readStep(step: StepId, fd: FormData, verticals: string[]): CreatorProfile {
  const all = (k: string) => fd.getAll(k).map((x) => clean(x, 80)).filter(Boolean);
  switch (step) {
    case 'about': {
      const country = clean(fd.get('country'), 60) || 'United States';
      return { legal_name: clean(fd.get('legal_name'), 120), display_name: clean(fd.get('display_name'), 60), phone: clean(fd.get('phone'), 30).replace(/[^\d+()\-\s]/g, ''),
        country, state: country === 'United States' ? clean(fd.get('state'), 2).toUpperCase() : '', sms_opt_in: fd.get('sms_opt_in') === 'on' };
    }
    case 'socials': {
      const socials: Social[] = [];
      for (const p of PLATFORMS) {
        const handle = normalizeHandle(p.id, String(fd.get(`${p.id}_handle`) ?? ''));
        if (!handle) continue;
        const urlIn = clean(fd.get(`${p.id}_url`), 300);
        const url = /^https:\/\/[^\s]+$/.test(urlIn) ? urlIn : p.url(handle);
        socials.push({ platform: p.id, handle, url, followers: parseCount(fd.get(`${p.id}_followers`)), avg_views: parseCount(fd.get(`${p.id}_views`)) });
      }
      const primary = clean(fd.get('primary_platform'), 20) as PlatformId;
      return { socials, primary_platform: socials.some((s) => s.platform === primary) ? primary : (socials[0]?.platform ?? '') };
    }
    case 'audience':
      return { niche: clean(fd.get('niche'), 160), audience_age: all('audience_age').filter((a) => AGE_RANGES.includes(a)), audience_location: clean(fd.get('audience_location'), 160),
        interests: clean(fd.get('interests'), 300), content_styles: all('content_styles').filter((c) => CONTENT_STYLES.includes(c)) };
    case 'goals':
      return { experience: EXPERIENCE.includes(clean(fd.get('experience'), 80)) ? clean(fd.get('experience'), 80) : '', networks_used: clean(fd.get('networks_used'), 300),
        offer_categories: all('offer_categories').filter((v) => verticals.includes(v)), hours_per_week: parseCount(fd.get('hours_per_week')), goal_90d: clean(fd.get('goal_90d'), 60) };
    default:
      return {};
  }
}

/** What is still missing for a step (empty = complete). */
export function missing(step: StepId, p: CreatorProfile): string[] {
  const m: string[] = [];
  if (step === 'about') {
    if ((p.legal_name ?? '').length < 3) m.push('legal name');
    if ((p.display_name ?? '').length < 2) m.push('display name');
    if ((p.phone ?? '').replace(/\D/g, '').length < 7) m.push('phone');
    if (!p.country) m.push('country');
    if (p.country === 'United States' && !US_STATES.includes(p.state ?? '')) m.push('state');
  }
  if (step === 'socials' && !(p.socials ?? []).length) m.push('at least one platform');
  if (step === 'audience') {
    if ((p.niche ?? '').length < 3) m.push('niche');
    if (!(p.content_styles ?? []).length) m.push('content style');
  }
  if (step === 'goals') {
    if (!p.experience) m.push('experience');
    if (!(p.offer_categories ?? []).length) m.push('offer categories');
    if (!p.hours_per_week) m.push('weekly hours');
    if (!p.goal_90d) m.push('90-day goal');
  }
  if (step === 'photo' && !p.photo) m.push('photo or skip');
  return m;
}

export function firstIncomplete(p: CreatorProfile): number {
  const i = STEPS.findIndex((s) => s.id !== 'account' && missing(s.id, p).length > 0);
  return i < 0 ? STEPS.length - 1 : i;
}

const STATE_NAMES: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE',
  'district of columbia': 'DC', 'washington dc': 'DC', 'washington d c': 'DC', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL',
  indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI',
  minnesota: 'MN', mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA',
  'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA',
  washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
};

/** Free-text state ("New York", "ny", "N.Y.") -> two-letter code; anything unrecognised -> '' so onboarding asks again. */
export function stateCode(v: unknown): string {
  const s = clean(v, 60).replace(/\./g, '').replace(/[,]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!s) return '';
  const compact = s.replace(/\s/g, '').toUpperCase();
  if (compact.length === 2 && US_STATES.includes(compact)) return compact;
  return STATE_NAMES[s] ?? '';
}

/** Prefill from an /apply application so creators never answer twice. */
export function fromApplication(app: { name?: string; phone?: string; country?: string; state?: string; answers?: any } | null): CreatorProfile {
  if (!app) return {};
  const a = app.answers ?? {};
  const known = new Set(PLATFORMS.map((p) => p.id as string));
  const socials: Social[] = (a.socials ?? []).map((s: any) => {
    const platform = (known.has(String(s.platform).toLowerCase()) ? String(s.platform).toLowerCase() : 'other') as PlatformId;
    const handle = normalizeHandle(platform, String(s.handle ?? ''));
    const def = PLATFORMS.find((p) => p.id === platform)!;
    return { platform, handle, url: /^https:\/\//.test(s.url ?? '') ? s.url : def.url(handle), followers: parseCount(s.followers), avg_views: parseCount(s.avg_views) };
  }).filter((s: Social) => s.handle);
  const country = /^(us|usa|united states)/i.test(app.country ?? '') ? 'United States' : clean(app.country, 60);
  return {
    legal_name: clean(app.name, 120), display_name: clean(app.name, 60), phone: clean(app.phone, 30), country, state: stateCode(app.state),
    socials, primary_platform: socials[0]?.platform ?? '', niche: clean(a.niche, 160),
    audience_age: a.audience_age ? [String(a.audience_age)].filter((x) => AGE_RANGES.includes(x)) : [], audience_location: clean(a.audience_location, 160),
    interests: clean(a.interests, 300), content_styles: (a.content_styles ?? []).filter((c: string) => CONTENT_STYLES.includes(c)),
    experience: EXPERIENCE.includes(a.experience) ? a.experience : '', networks_used: clean(a.networks_used, 300), offer_categories: (a.offer_types ?? []).map((x: unknown) => clean(x, 80)), hours_per_week: parseCount(a.hours_per_week), goal_90d: clean(a.goal_90d, 60),
  };
}

/** Default avatar when no photo was uploaded: the Instagram picture via unavatar (any platform handle as fallback). */
export function fallbackAvatar(socials: Social[]): string | null {
  const ig = socials.find((s) => s.platform === 'instagram') ?? socials.find((s) => ['tiktok', 'youtube', 'x'].includes(s.platform));
  if (!ig) return null;
  const svc = ig.platform === 'x' ? 'twitter' : ig.platform;
  return `https://unavatar.io/${svc}/${encodeURIComponent(ig.handle)}`;
}
