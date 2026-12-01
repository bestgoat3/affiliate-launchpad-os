// Traffic source classification. Priority: utm_source → our own ?src= hand-off (bridge/profile pages)
// → in-app browser user agent → referrer host → 'direct'. Always returns one of SOURCE_KEYS.

export const SOURCE_KEYS = [
  'tiktok', 'instagram', 'youtube', 'x', 'facebook', 'snapchat', 'threads', 'linkedin', 'pinterest', 'reddit',
  'google', 'bing', 'whatsapp', 'telegram', 'discord', 'email', 'link-in-bio', 'direct', 'other',
] as const;
export type SourceKey = (typeof SOURCE_KEYS)[number];

export const SOURCE_LABELS: Record<SourceKey, string> = {
  tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', x: 'X (Twitter)', facebook: 'Facebook', snapchat: 'Snapchat',
  threads: 'Threads', linkedin: 'LinkedIn', pinterest: 'Pinterest', reddit: 'Reddit', google: 'Google', bing: 'Bing',
  whatsapp: 'WhatsApp', telegram: 'Telegram', discord: 'Discord', email: 'Email', 'link-in-bio': 'Link in bio', direct: 'Direct', other: 'Other',
};

const isKey = (s: string): s is SourceKey => (SOURCE_KEYS as readonly string[]).includes(s);

// Common utm_source spellings creators and tools use.
const UTM_ALIASES: Record<string, SourceKey> = {
  tt: 'tiktok', tiktok: 'tiktok', 'tik tok': 'tiktok', ig: 'instagram', insta: 'instagram', instagram: 'instagram', yt: 'youtube', youtube: 'youtube',
  twitter: 'x', x: 'x', fb: 'facebook', facebook: 'facebook', meta: 'facebook', snap: 'snapchat', snapchat: 'snapchat', threads: 'threads',
  linkedin: 'linkedin', li: 'linkedin', pinterest: 'pinterest', pin: 'pinterest', reddit: 'reddit', google: 'google', bing: 'bing',
  whatsapp: 'whatsapp', wa: 'whatsapp', telegram: 'telegram', tg: 'telegram', discord: 'discord', email: 'email', newsletter: 'email',
  mail: 'email', gmail: 'email', linktree: 'link-in-bio', linktr: 'link-in-bio', beacons: 'link-in-bio', stan: 'link-in-bio',
  'link-in-bio': 'link-in-bio', bio: 'link-in-bio', direct: 'direct',
};

const UA_RULES: [RegExp, SourceKey][] = [
  [/Instagram/i, 'instagram'],
  [/Barcelona/i, 'threads'], // Threads in-app browser
  [/musical_ly|BytedanceWebview|TikTok|trill_/i, 'tiktok'],
  [/FBAN|FBAV|FB_IAB|FB4A|FBIOS/i, 'facebook'],
  [/Snapchat/i, 'snapchat'],
  [/LinkedInApp/i, 'linkedin'],
  [/Pinterest/i, 'pinterest'],
  [/Twitter/i, 'x'],
  [/WhatsApp/i, 'whatsapp'],
  [/Telegram/i, 'telegram'],
  [/Discord/i, 'discord'],
];

const HOST_RULES: [RegExp, SourceKey][] = [
  // Webmail first: mail.google.com must count as email, not Google search.
  [/(^|\.)(mail\.google\.com|outlook\.(live|office)\.com|mail\.yahoo\.com|mail\.aol\.com|proton\.me|icloud\.com)$/, 'email'],
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, 'x'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(facebook\.com|fb\.me|fb\.com|messenger\.com)$/, 'facebook'],
  [/(^|\.)threads\.(net|com)$/, 'threads'],
  [/(^|\.)snapchat\.com$/, 'snapchat'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
  [/(^|\.)(pinterest\.[a-z.]+|pin\.it)$/, 'pinterest'],
  [/(^|\.)(reddit\.com|redd\.it)$/, 'reddit'],
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
  [/(^|\.)(t\.me|telegram\.org|telegram\.me)$/, 'telegram'],
  [/(^|\.)(discord\.com|discord\.gg|discordapp\.com)$/, 'discord'],
  [/(^|\.)(linktr\.ee|beacons\.ai|stan\.store|bio\.link|lnk\.bio|campsite\.bio|komi\.io|hoo\.be)$/, 'link-in-bio'],
];

export function refHost(referrer: string): string | null {
  try { return new URL(referrer).hostname.toLowerCase().replace(/^www\./, '') || null; } catch { return null; }
}

export function classifySource(input: { utmSource?: string | null; src?: string | null; ua?: string | null; referrer?: string | null; ownHosts?: string[] }): SourceKey {
  const utm = (input.utmSource ?? '').trim().toLowerCase();
  if (utm) return UTM_ALIASES[utm] ?? (isKey(utm) ? utm : 'other');
  const src = (input.src ?? '').trim().toLowerCase();
  if (src && isKey(src)) return src;
  const ua = input.ua ?? '';
  for (const [re, k] of UA_RULES) if (re.test(ua)) return k;
  const host = refHost(input.referrer ?? '');
  if (!host) return 'direct';
  if (input.ownHosts?.some((h) => host === h || host.endsWith('.' + h))) return 'direct';
  for (const [re, k] of HOST_RULES) if (re.test(host)) return k;
  if (/mail/.test(host)) return 'email';
  return 'other';
}

export function normalizeSource(s: string | null | undefined): SourceKey {
  const k = (s ?? '').toLowerCase();
  return isKey(k) ? k : (UTM_ALIASES[k] ?? (k ? 'other' : 'direct'));
}
