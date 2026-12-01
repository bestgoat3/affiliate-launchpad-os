import { normalizeSource, type SourceKey } from './sources';

// A creator's public social profiles, shown at the top of their profile page (/c/{slug}).
export interface Social { platform: SourceKey; handle: string; url: string }

export const SOCIAL_PLATFORMS: { key: SourceKey; label: string }[] = [
  { key: 'tiktok', label: 'TikTok' }, { key: 'instagram', label: 'Instagram' }, { key: 'youtube', label: 'YouTube' },
  { key: 'x', label: 'X' }, { key: 'facebook', label: 'Facebook' }, { key: 'threads', label: 'Threads' },
  { key: 'snapchat', label: 'Snapchat' }, { key: 'linkedin', label: 'LinkedIn' }, { key: 'pinterest', label: 'Pinterest' },
  { key: 'link-in-bio', label: 'Website / link in bio' },
];

const PROFILE_URL: Partial<Record<SourceKey, (h: string) => string>> = {
  tiktok: (h) => `https://www.tiktok.com/@${h}`, instagram: (h) => `https://www.instagram.com/${h}`, youtube: (h) => `https://www.youtube.com/@${h}`,
  x: (h) => `https://x.com/${h}`, facebook: (h) => `https://www.facebook.com/${h}`, threads: (h) => `https://www.threads.net/@${h}`,
  snapchat: (h) => `https://www.snapchat.com/add/${h}`, linkedin: (h) => `https://www.linkedin.com/in/${h}`, pinterest: (h) => `https://www.pinterest.com/${h}`,
};

function safeUrl(u: string): string {
  try {
    const x = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.toString() : '';
  } catch { return ''; }
}

/** Accepts loose input ("TikTok", "@name", a pasted URL) and returns clean, safe socials (max 6). */
export function normalizeSocials(input: { platform?: string; handle?: string; url?: string }[] | null | undefined): Social[] {
  const out: Social[] = [];
  for (const s of input ?? []) {
    const raw = String(s.platform ?? '').toLowerCase();
    const platform = raw === 'newsletter' ? 'email' : raw === 'podcast' || raw === 'website' ? 'link-in-bio' : normalizeSource(raw);
    let handle = String(s.handle ?? '').trim();
    let url = String(s.url ?? '').trim();
    if (/^https?:\/\//i.test(handle) && !url) { url = handle; handle = ''; }
    if (!handle && url) { try { handle = new URL(safeUrl(url)).pathname.split('/').filter(Boolean).pop() ?? ''; } catch { /* ignore */ } }
    handle = handle.replace(/^@+/, '').replace(/[^\w.\-]/g, '').slice(0, 40);
    if (!handle && !url) continue;
    const built = handle && PROFILE_URL[platform] ? PROFILE_URL[platform]!(handle) : '';
    const finalUrl = url ? safeUrl(url) : built;
    if (!handle && !finalUrl) continue;
    out.push({ platform, handle, url: finalUrl });
    if (out.length >= 6) break;
  }
  return out;
}

/** Reads social_platform_i / social_handle_i / social_url_i form fields (i = 0..5). */
export function socialsFromForm(fd: FormData): Social[] {
  const rows = [];
  for (let i = 0; i < 6; i++) {
    rows.push({ platform: String(fd.get(`social_platform_${i}`) ?? ''), handle: String(fd.get(`social_handle_${i}`) ?? ''), url: String(fd.get(`social_url_${i}`) ?? '') });
  }
  return normalizeSocials(rows);
}
